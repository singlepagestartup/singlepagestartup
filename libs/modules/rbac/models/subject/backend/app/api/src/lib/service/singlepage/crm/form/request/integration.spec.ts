/**
 * BDD Scenario: a guest retries a two-step CRM form.
 * Given: the stored form defines its required inputs and available options.
 * When: a guest submits invalid values, then replays or changes valid submissions.
 * Then: invalid forms create no requests. Each accepted submission keeps one
 * request with its original notification outcome and schedules delivery once.
 */
import { spawnSync } from "node:child_process";

it("validates the stored CRM graph, saves one Request per submission and separates notification outcomes", () => {
  // Use the effective Subject and its access hooks. Only notification scheduling is replaced.
  const script = String.raw`
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {getDrizzle,getPostgresClient} from "@sps/shared-backend-database-config";
import {createAppAssembly,withConsistencyDatabase} from "@sps/shared-backend-api";
import {Provider as KvProvider} from "@sps/providers-kv";
import {DATABASE_OPTIONS, KV_PROVIDER} from "@sps/shared-utils";
import {configureSubjectRecordAccess} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";

assert(["localhost","127.0.0.1","::1"].includes(String(DATABASE_OPTIONS.host)),"Local PostgreSQL is required for rollback fixtures");
const subjectService=configureSubjectRecordAccess(createAppAssembly());
const crm=subjectService.modules.crm;
const notifications=subjectService.modules.notification;
const postgres=getPostgresClient();
const prefix="issue376-crm-"+randomUUID();
const created=[];
const requestIds=[];
const outcomes=[];
const deliveries=[];
const rollback=Error("ROLLBACK_CRM_ACCEPTANCE_FIXTURE");
const originalNotify=subjectService.notify;
let delivery="sent";
let subject,form,expectedDeliveries,activeSubmissionId;
const filter=(column,value,method="eq")=>({params:{filters:{and:[{column,method,value}]}}});
const create=async(service,data)=>{
 const record=await service.create({data});
 assert(record?.id,"Effective service must return a persisted ID");
 created.push({service,id:record.id});
 return record;
};
const formLinks=()=>crm.formsToRequests.find(filter("formId",form.id));
subjectService.notify=async props=>{
 // The scheduler catches transport errors. Record every attempt and check
 // the data outside that catch, including when the transport reports failure.
 const attempt = { props };
 deliveries.push(attempt);
 attempt.linkedIds = (await formLinks()).map(link => link.requestId);
 const savedRows = await crm.request.find(filter("payload->>submissionId",activeSubmissionId));
 attempt.requestIds = savedRows.map(row => row.id);
 return {notificationService:{notifications:[{id:randomUUID(),status:delivery==="queued"?"new":delivery}]}};
};
try{
 await getDrizzle({}).transaction(async tx=>withConsistencyDatabase(tx,async()=>{
  subject=await create(subjectService,{slug:prefix+"-guest"});
  const admin=await create(subjectService,{slug:prefix+"-recipient"});
  let [role]=await subjectService.module.role.find(filter("slug","admin"));
  if(!role)role=await create(subjectService.module.role,{slug:"admin",title:"Administrator"});
  await create(subjectService.module.subjectsToRoles,{subjectId:admin.id,roleId:role.id});
  let [topic]=await notifications.topic.find(filter("slug","information"));
  if(!topic)topic=await create(notifications.topic,{slug:"information",title:"Information"});
  const variants=["generate-email-crm-form-request-created-admin","generate-telegram-crm-form-request-created-admin"];
  for(const variant of variants) {
   if(!(await notifications.template.find(filter("variant",variant))).length) {
    await create(notifications.template,{slug:prefix+"-"+variant,title:"CRM acceptance",variant});
   }
  }
  const admins=await subjectService.module.subjectsToRoles.find(filter("roleId",role.id));
  const recipientIds=[...new Set(admins.map(link=>link.subjectId))];
  assert(recipientIds.includes(admin.id));
  expectedDeliveries=variants.length*recipientIds.length;
  assert(expectedDeliveries>0);

  form=await create(crm.form,{slug:prefix+"-form",title:{en:"Stored contact form"}});
  const details=await create(crm.step,{slug:prefix+"-details",title:{en:"Stored details"}});
  const contact=await create(crm.step,{slug:prefix+"-contact",title:{en:"Stored contact"}});
  const foreignStep=await create(crm.step,{slug:prefix+"-foreign-step"});
  const name=await create(crm.input,{slug:prefix+"-name",variant:"text-default",type:"text",isRequired:true,title:{en:"Stored name"}});
  const select=await create(crm.input,{slug:prefix+"-select",variant:"select-option-default",type:"select",isRequired:true,title:{en:"Stored interest"}});
  const note=await create(crm.input,{slug:prefix+"-note",variant:"textarea-default",isRequired:true,title:{en:"Stored message"}});
  const foreignInput=await create(crm.input,{slug:prefix+"-foreign-input",variant:"text-default"});
  const option=await create(crm.option,{slug:prefix+"-option",title:{en:"Stored selected option"}});
  const foreignOption=await create(crm.option,{slug:prefix+"-foreign-option",title:{en:"Unlinked option"}});
  await create(crm.formsToSteps,{formId:form.id,stepId:details.id,orderIndex:20});
  await create(crm.formsToSteps,{formId:form.id,stepId:contact.id,orderIndex:10});
  await create(crm.stepsToInputs,{stepId:contact.id,inputId:select.id,orderIndex:20});
  await create(crm.stepsToInputs,{stepId:contact.id,inputId:name.id,orderIndex:10});
  await create(crm.stepsToInputs,{stepId:details.id,inputId:note.id,orderIndex:10});
  await create(crm.stepsToInputs,{stepId:foreignStep.id,inputId:foreignInput.id});
  await create(crm.inputsToOptions,{inputId:select.id,optionId:option.id,orderIndex:10});
  await create(crm.inputsToOptions,{inputId:foreignInput.id,optionId:foreignOption.id,orderIndex:10});

  const submission=()=>({submissionId:randomUUID(),steps:[
   {id:contact.id,inputs:[{id:name.id,string:"CRM integration sender"},{id:select.id,option:option.id}]},
   {id:details.id,inputs:[{id:note.id,string:"CRM integration message"}]},
  ]});
  const execute=data=>subjectService.crmModuleFormRequestCreate({subjectId:subject.id,crmModuleFormId:form.id,data});
  const invalid=[
   ["required",data=>{data.steps[0].inputs.shift();},/required CRM Input is missing/],
   ["option",data=>{data.steps[0].inputs[1].option=foreignOption.id;},/CRM Option does not belong/],
   ["step",data=>{data.steps[0].id=foreignStep.id;},/CRM Step does not belong/],
   ["input",data=>{data.steps[0].inputs[0].id=foreignInput.id;},/CRM Input does not belong/],
   ["type",data=>{data.steps[0].inputs[0]={id:name.id,number:42};},/invalid type/],
   ["duplicate",data=>{data.steps[0].inputs.push(data.steps[0].inputs[0]);},/duplicated/],
  ];
  for(const [label,change,error] of invalid){
   const data=submission();change(data);
   await assert.rejects(()=>execute(data),error,label);
   assert.deepEqual(await formLinks(),[],label+" must not create a Request relation");
   assert.deepEqual(await crm.request.find(filter("payload->>subjectId",subject.id)),[],label+" must not create an orphan Request");
   assert.equal(deliveries.length,0,label+" must not reach notification transport");
  }

  for(const status of ["failed","sent","queued"]){
   delivery=status;
   const data=submission();
   activeSubmissionId=data.submissionId;
   data.steps[0].inputs[0].title={en:"FORGED LABEL"};
   data.steps[0].inputs[1].option={id:option.id,title:{en:"FORGED OPTION"}};
   const before=deliveries.length;
   const first=await execute(data);
   const receipt=first.submissionResult;
   assert.deepEqual(receipt,{saved:true,requestId:receipt.requestId,formId:form.id,notificationStatus:status,replayed:false});
   requestIds.push(receipt.requestId);
   const persisted=await crm.request.findById({id:receipt.requestId});
   assert(persisted,"Receipt must identify a real Request");
   assert.equal(persisted.payload.subjectId,subject.id);
   assert.equal(persisted.payload.formId,form.id);
   assert.equal(persisted.payload.submissionId,data.submissionId);
   assert.equal(persisted.payload.notificationStatus,status);
   const normalized=persisted.payload.form;
   assert.equal(normalized.title.en,"Stored contact form");
   assert.deepEqual(normalized.steps.map(step=>step.id),[contact.id,details.id]);
   assert.deepEqual(normalized.steps[0].inputs.map(input=>input.id),[name.id,select.id]);
   assert.equal(normalized.steps[0].inputs[0].title.en,"Stored name");
   assert.equal(normalized.steps[0].inputs[0].string,"CRM integration sender");
   assert.equal(normalized.steps[0].inputs[1].option.id,option.id);
   assert.equal(normalized.steps[0].inputs[1].option.title.en,"Stored selected option");
   assert.equal(normalized.steps[1].inputs[0].string,"CRM integration message");
   assert(!JSON.stringify(persisted).includes("FORGED"));
   const sent = deliveries.slice(before);
   assert.equal(sent.length,expectedDeliveries);
   for (const recipientId of recipientIds) {
    const channelIds = sent.filter(({props}) => props.subjectId === recipientId)
      .map(({props}) => props.data.notification.template.id);
    assert.equal(new Set(channelIds).size, variants.length, "Each admin gets both channels");
   }
   for (const attempt of sent) {
    assert.deepEqual(attempt.requestIds, [receipt.requestId], "The request must exist before delivery");
    assert(attempt.linkedIds.includes(receipt.requestId), "The form must be linked before delivery");
    const { data } = attempt.props;
    assert.equal(data.eventKey, "crm:form-request:" + receipt.requestId);
    const message = data.notification.notification.data;
    assert.equal(message.rbac.subject.id, subject.id);
    assert.equal(message.crm.form.id,form.id);
    assert.deepEqual(JSON.parse(JSON.stringify(message.crm.form)), normalized);
   }
   const replay=await execute(data);
   assert.deepEqual(replay.submissionResult,{...receipt,replayed:true});
   assert.equal(deliveries.length-before,expectedDeliveries,"Replay must not retry delivery");
   const changed=structuredClone(data);changed.steps[0].inputs[0].string="Changed values";
   await assert.rejects(()=>execute(changed),/already used with different values/);
   assert.equal(deliveries.length-before,expectedDeliveries,"Changed replay must not retry delivery");
   const links=await formLinks();
   assert.equal(links.filter(link=>link.requestId===receipt.requestId).length,1);
   assert.equal(links.length,requestIds.length);
   const rows=await crm.request.find(filter("payload->>subjectId",subject.id));
   assert.equal(rows.length,requestIds.length,"Each submission ID must own one real Request");
   const saved = rows.find(row => row.id === receipt.requestId);
   assert(saved, "Changing a replay must preserve the original request");
   assert.deepEqual(saved.payload.form, normalized);
   outcomes.push(saved.payload.notificationStatus);
  }
  assert.equal(new Set(requestIds).size,3);
  throw rollback;
 }));
 throw Error("CRM fixture transaction unexpectedly committed");
}catch(error){if(error!==rollback)throw error;}
finally{
 subjectService.notify=originalNotify;
 try{
  for(const {service,id} of created)assert(!(await service.findById({id})),"Fixture record must be rolled back: "+id);
  for(const id of requestIds)assert(!(await crm.request.findById({id})),"Request must be rolled back: "+id);
 } finally {
  try {
   await postgres.end();
  } finally {
   const kv = new KvProvider({ type: KV_PROVIDER }).client;
   if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
  }
 }
}
console.log(JSON.stringify(outcomes));
`;
  const result = spawnSync(
    "bun",
    [
      "--tsconfig-override",
      "tsconfig.base.json",
      "--env-file=apps/api/.env",
      "--eval",
      script,
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 5 * 1024 * 1024,
      env: {
        ...process.env,
        RBAC_SECRET_KEY: "issue376-isolated-crm-integration",
        BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
        BUG_SERVICE_TELEGRAM_CHAT_ID: "",
        BUG_SERVICE_PROJECT: "",
      },
    },
  );
  // Bun's shutdown handler can exit with status 0 after a timeout.
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const exit = result.signal ?? "exit " + result.status;
    throw new Error("CRM form process " + exit + ": " + result.stderr);
  }
  if (!result.stdout.trim()) throw new Error("No saved CRM outcomes returned");
  expect(JSON.parse(result.stdout)).toEqual(["failed", "sent", "queued"]);
}, 70000);
