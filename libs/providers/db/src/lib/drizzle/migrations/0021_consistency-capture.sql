
INSERT INTO sps_consistency.state (id,value) VALUES ('epoch',gen_random_uuid()::text) ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION sps_consistency.bump(capture_keys text[]) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE k text;
BEGIN
  FOR k IN SELECT DISTINCT unnest(capture_keys) ORDER BY 1 LOOP
    INSERT INTO sps_consistency.generation(key,version) VALUES(k,1)
      ON CONFLICT(key) DO UPDATE SET version=sps_consistency.generation.version+1;
  END LOOP;
  INSERT INTO sps_consistency.outbox(operation_id,keys)
    VALUES(coalesce(nullif(current_setting('sps.operation_id',true),''),pg_current_xact_id()::text),to_jsonb(capture_keys));
  PERFORM pg_notify('sps_consistency','changed');
END $fn$;
-- Resolve the ordered physical keys once at installation, never on a row write.
CREATE OR REPLACE FUNCTION sps_consistency.text_indexes(target regclass) RETURNS jsonb
LANGUAGE sql STABLE AS $fn$
  SELECT coalesce(jsonb_agg(columns ORDER BY columns),'[]'::jsonb)
  FROM (
    SELECT jsonb_agg(a.attname ORDER BY k.ordinality) AS columns
    FROM pg_index i
    CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(num,ordinality)
    JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num
    LEFT JOIN pg_collation c ON c.oid=a.attcollation
    WHERE i.indrelid=target AND i.indisunique AND i.indisvalid
      -- An active-only unique key still identifies the requested permission.
      -- Capture both the previous and current key on every row transition.
      AND (i.indpred IS NULL OR pg_get_expr(i.indpred,i.indrelid)='(deleted_at IS NULL)')
      AND i.indexprs IS NULL AND i.indnkeyatts>1
      AND k.ordinality<=i.indnkeyatts
    GROUP BY i.indexrelid
    HAVING bool_and(a.atttypid='text'::regtype AND a.attnotnull AND c.collisdeterministic)
  ) indexes;
$fn$;
CREATE OR REPLACE FUNCTION sps_consistency.capture() RETURNS trigger LANGUAGE plpgsql AS $fn$
DECLARE resource text := TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME;
  uuid_columns text[] := ARRAY(SELECT jsonb_array_elements_text(coalesce(TG_ARGV[0],'[]')::jsonb));
  indexed_fields jsonb; digest text;
  row_data jsonb; item record; ks text[] := ARRAY[]::text[]; old_data jsonb; new_data jsonb; shard integer;
BEGIN
  IF TG_OP='TRUNCATE' THEN
    PERFORM sps_consistency.bump(ARRAY[resource||'|reset']);
    RETURN NULL;
  END IF;
  IF TG_OP <> 'INSERT' THEN old_data := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN new_data := to_jsonb(NEW); END IF;
  -- Foreign key cascades also fire here. A physical delete leaves no tombstone.
  IF TG_OP='DELETE' THEN
    DELETE FROM sps_transfer.record AS imported
      WHERE imported.resource = TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME
        AND imported.local_id = old_data->>'id';
  END IF;
  -- A restored, re-deleted or destroyed record no longer belongs to its old batch.
  IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND old_data->>'deleted_at' IS DISTINCT FROM new_data->>'deleted_at') THEN
    DELETE FROM sps_transfer.cascade_deletion AS member
      WHERE member.resource = TG_TABLE_SCHEMA||'.'||TG_TABLE_NAME
        AND member.local_id = old_data->>'id';
  END IF;
  IF old_data IS NOT DISTINCT FROM new_data THEN RETURN NULL; END IF;
  FOR row_data IN SELECT v FROM (VALUES(old_data),(new_data)) AS rows(v) WHERE v IS NOT NULL LOOP
    shard := get_byte(sha256(convert_to(coalesce(row_data->>'id',row_data::text),'UTF8')),0)%16;
    ks := array_append(ks,resource||'|*|'||shard::text);
    FOR item IN SELECT key,value FROM jsonb_each(row_data) WHERE jsonb_typeof(value)='string' AND key=ANY(uuid_columns) LOOP
      ks := array_append(ks,resource||'|'||item.key||'|'||encode(sha256(convert_to(item.value#>>'{}','UTF8')),'hex'));
    END LOOP;
    IF TG_NARGS>1 THEN
      FOR indexed_fields IN SELECT jsonb_array_elements(TG_ARGV[1]::jsonb) LOOP
        -- PostgreSQL text cannot contain NUL. Hash names and values in index order.
        SELECT encode(sha256(string_agg(
          convert_to(name,'UTF8')||decode('00','hex')||convert_to(row_data->>name,'UTF8'),
          decode('00','hex') ORDER BY ordinality
        )),'hex') INTO digest
        FROM jsonb_array_elements_text(indexed_fields) WITH ORDINALITY AS fields(name,ordinality);
        ks := array_append(ks,resource||'|=|'||digest);
      END LOOP;
    END IF;
  END LOOP;
  PERFORM sps_consistency.bump(ks);
  RETURN NULL;
END $fn$;
CREATE OR REPLACE FUNCTION sps_consistency.install_capture(resource_name text, resource_topic text, resource_columns jsonb) RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE schema_name text:=split_part(resource_name,'.',1); table_name text:=split_part(resource_name,'.',2); uuid_columns jsonb; indexes jsonb;
BEGIN
  IF schema_name='sps_consistency' OR schema_name IN ('pg_catalog','information_schema','drizzle') THEN
    RAISE EXCEPTION 'Infrastructure capture is prohibited';
  END IF;
  INSERT INTO sps_consistency.resource(resource,topic,columns) VALUES(resource_name,resource_topic,resource_columns)
    ON CONFLICT(resource) DO UPDATE SET topic=excluded.topic,columns=excluded.columns;
  IF to_regclass(format('%I.%I',schema_name,table_name)) IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(attname),'[]'::jsonb) INTO uuid_columns FROM pg_attribute WHERE attrelid=to_regclass(resource_name) AND atttypid='uuid'::regtype AND attnum>0 AND NOT attisdropped;
    indexes := sps_consistency.text_indexes(to_regclass(resource_name));
    EXECUTE format('DROP TRIGGER IF EXISTS sps_consistency_rows ON %I.%I',schema_name,table_name);
    EXECUTE format('CREATE TRIGGER sps_consistency_rows AFTER INSERT OR UPDATE OR DELETE ON %I.%I FOR EACH ROW EXECUTE FUNCTION sps_consistency.capture(%L%s)',schema_name,table_name,uuid_columns::text,CASE WHEN indexes='[]'::jsonb THEN '' ELSE format(',%L',indexes::text) END);
    EXECUTE format('DROP TRIGGER IF EXISTS sps_consistency_truncate ON %I.%I',schema_name,table_name);
    EXECUTE format('CREATE TRIGGER sps_consistency_truncate AFTER TRUNCATE ON %I.%I FOR EACH STATEMENT EXECUTE FUNCTION sps_consistency.capture()',schema_name,table_name);
  END IF;
END $fn$;

SELECT sps_consistency.install_capture(resource, topic, columns)
FROM sps_consistency.resource WHERE to_regclass(resource) IS NOT NULL ORDER BY resource;

-- A changed capture contract invalidates older dependency vectors atomically.
SELECT sps_consistency.bump(ARRAY(SELECT resource||'|reset' FROM sps_consistency.resource ORDER BY resource));
UPDATE sps_consistency.state SET value=gen_random_uuid()::text WHERE id='epoch';
