---
date: 2026-12-20T08:53:37Z
researcher: flakecode
git_commit: b50d7d1d3cde86fc61b6c2b9e39f60b2dff0f752
branch: codex/issue-267
repository: singlepagestartup
topic: "Namespace PR description artifacts by repository"
tags: [research, codebase, describe-pr, repository-context, downstream-migrations]
status: complete
last_updated: 2026-12-20
last_updated_by: flakecode
---

# Research: Namespace PR description artifacts by repository

**Date**: 2026-12-20
**Researcher**: flakecode
**Git Commit**: `b50d7d1d3cde86fc61b6c2b9e39f60b2dff0f752`
**Branch**: `codex/issue-267`
**Repository**: singlepagestartup

## Research Question

Почему у разных репозиториев совпадают пути к описаниям PR, какие документы зависят от этих путей и что произойдёт при обновлении дочернего проекта? В [issue #267](https://github.com/singlepagestartup/singlepagestartup/issues/267) также поставлены вопросы о ссылках, автоматической проверке и миграции.

## Summary

У SPS [PR #259](https://github.com/singlepagestartup/singlepagestartup/pull/259) посвящён поведению HTTP-кеша при отказе Redis. В другом репозитории такой же номер может быть у совершенно другого изменения. Для обоих PR команда `describe_pr` ищет и перезаписывает один и тот же файл `thoughts/shared/prs/259_description.md`, а затем передаёт его в GitHub. Если проект унаследовал этот файл, команда примет описание SPS за предыдущую редакцию своего PR.

По уточнённому объёму №267 документы фреймворка относятся к `singlepage/`, документы каждого дочернего проекта в его репозитории — к `startup/`. Это касается всех семи категорий. Полное имя репозитория по-прежнему определяет, какой PR или задачу открывать в GitHub. Два PR №259 независимы, даже когда в рабочем каталоге есть оба файла.

### Откуда взялись разные пути

| Дата            | Изменение                                                                                                                                                                                                                                                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 27 февраля 2026 | [Первая версия `describe_pr`](https://github.com/singlepagestartup/singlepagestartup/blob/94750091938bc3ac39da741ac301c4a48d2b0b7d/.claude/commands/describe_pr.md#L25) проверяла, записывала и публиковала `prs/{number}_description.md` на строках 25, 67 и 72.                                                                                                                                                 |
| 28 февраля      | [Коммит `18ced42ef2`](https://github.com/singlepagestartup/singlepagestartup/commit/18ced42ef2dc838a2d93f004b65963e48e901deb) добавил папку с [коротким именем репозитория](https://github.com/singlepagestartup/singlepagestartup/blob/18ced42ef2dc838a2d93f004b65963e48e901deb/.claude/README.md#L150-L170) для тикетов, исследований, планов и передачи работы. Команда `describe_pr` сохранила исходный путь. |
| 2 мая           | [Коммит `295b9af260`](https://github.com/singlepagestartup/singlepagestartup/commit/295b9af2607d775afba725bcf66dbc46593f02da) добавил в `describe_pr` проверку прогресса через `handoffs/REPO_NAME/`. Путь самого описания остался прежним.                                                                                                                                                                       |
| 4 августа       | В [настройках Studio](https://github.com/singlepagestartup/singlepagestartup/blob/aa28801d95ab356f06c74fe31d5992b7d40cbc63/apps/studio/workspace/config.yaml#L2-L4) появились два слоя. Область действия этих настроек — документы `apps/studio/workspace/`.                                                                                                                                                      |

В доступной локальной истории всех веток и тегов не нашлось файлов `thoughts/shared/<категория>/singlepage/…` или `…/startup/…`. История `describe_pr` с учётом переименований показывает пропуск в первоначальном разделении по репозиториям. Текущий [контракт инженерных команд](../../../../.agents/contracts/engineering/repository-context.md#artifact-namespace) всё ещё требует короткое имя. Первоначальное исследование рассматривало его как целевой каталог. Ниже этот вариант сохранён для объяснения результатов первого опыта.

### Что определяет Studio

[Правило выбора слоя](../../../../.agents/contracts/inheritance.md#layer-resolution) отвечает на вопрос, кому принадлежит документ. [Функция `resolveWorkspaceLayer`](../../../../tools/studio/workspace/repository-layer.ts) в автоматическом режиме читает GitHub-адрес `origin`. Если адрес распознать нельзя, она проверяет `TARGET_REPO` и `GITHUB_REPOSITORY`. В [настройках](../../../../apps/studio/workspace/utils/config.yaml) для `singlepagestartup/singlepagestartup` задан `singlepage`, для остальных репозиториев по умолчанию действует `startup`. При неизвестном репозитории учитывается локальный `active_layer`, затем значение по умолчанию. Противоречие между локальным слоем и известным репозиторием вызывает ошибку.

В этом каталоге автоматический выбор вернул `singlepage`. Для тестовых адресов `example/shop` и `other/singlepagestartup` результат — `startup`. Для №267 применим только выбор владельца. Слияние содержимого документов Studio и представление `default` для инженерных записей не нужны.

### Проверка семи категорий

На локальной `main` в ревизии `bd72383cf3` команда `git ls-tree -r --name-only bd72383cf3 -- thoughts/shared/` даёт 834 файла в семи категориях и один общий шаблон `thoughts/shared/pr_description.md`.

| Категория        | Файлов |
| ---------------- | -----: |
| `handoffs`       |     91 |
| `plans`          |    120 |
| `processes`      |    264 |
| `prs`            |     84 |
| `research`       |    173 |
| `retrospectives` |      6 |
| `tickets`        |     96 |

У 746 файлов уже есть каталог `singlepagestartup/`. Ещё 84 описания PR и четыре плана лежат прямо под категорией. В отдельном индексе Git после замены имени каталога и добавления `singlepage/` для 88 файлов все 834 пути уникальны даже без учёта регистра. До правки ссылок содержимое каждого файла сохранилось. Общий шаблон остался на месте.

В повторном опыте с `git merge-tree` исходный архив перенёсся без потерь. При изменении унаследованного №259 в дочернем проекте Git без конфликта поместил его текст в `prs/singlepage/259_description.md`. Новый №9999 остался в корне `prs/`. Когда собственные №259 и тикет №267 проекта уже лежали в `startup/`, обе пары сохранились вместе со всеми оригиналами SPS. Это модели слияния. Реальные дочерние репозитории не проверялись.

Пересчёт относительных путей от нового местоположения каждого документа затрагивает 300 Markdown-ссылок в 82 файлах, включая 29 изображений. Ещё 49 ссылок на изображения сохраняют цель при совместном переносе папки. Вне архива есть ссылки в `apps/studio/workspace/products/singlepage/singlepagestartup/website/crm-workflows.md:3` и `libs/modules/rbac/models/subject/README.md:1207`.

В девятом столбце [`ISSUE-240-test-audit.tsv`](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-240-test-audit.tsv) 2 184 ссылки на архив. В ревизии удалось проверить 2 143 цели с номерами строк. Ещё 41 ссылка ведёт в шесть локальных файлов по №295, №336 и №337, которых в этой ревизии нет. Они доступны в рабочей папке. Для оценки последствий переноса такие различия следует фиксировать отдельно.

## Detailed Findings

Следующие разделы описывают исходное исследование на `b50d7d1d3c` и первый эксперимент с 88 файлами.

### Как команда выбирает файл и PR

| Операция                             | Где она описана                                                | Что происходит                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Загрузка шаблона                     | `.agents/workflows/engineering/utilities/describe_pr.md:11–16` | Общий шаблон `thoughts/shared/pr_description.md` лежит в корне. У проекта может быть своя редакция.                           |
| Выбор и чтение PR                    | `describe_pr.md:22–26,34–40`                                   | `gh pr view`, `list` и `diff` используют окружение CLI. Отдельная команда не загружает конфигурацию проекта перед выбором PR. |
| Чтение, запись и публикация описания | `describe_pr.md:28–32,78–87`                                   | Во всех трёх местах путь содержит только номер. В `gh pr edit` тот же файл попадает через `--body-file`.                      |
| Возврат к задаче                     | `describe_pr.md:89–93`                                         | Для поиска прогресса уже используется `handoffs/REPO_NAME/ISSUE-N-progress.md`.                                               |

Claude и Codex исполняют одну инструкцию. Других действующих правил формирования пути к описанию вне `thoughts/` поиск по отслеживаемым файлам не выявил. Код приложений, SDK и схема БД в этом процессе не участвуют.

### Короткое имя и полный адрес репозитория

По [контракту](../../../../.agents/contracts/engineering/repository-context.md#artifact-namespace) каталог определяется через `TARGET_REPO_NAME`, а для GitHub доступно `TARGET_REPO_FULL_NAME` вида `owner/name`. Если распространить его на PR, для `singlepagestartup/singlepagestartup` и `example/shop` получатся разные пути внутри `thoughts/shared/prs/` — `singlepagestartup/259_description.md` и `shop/259_description.md`. У `a/shop` и `b/shop` короткое имя одинаково. Это ограничение общего соглашения для всех категорий.

При запуске через `core/30-implement.md:9–21,279–281` родительская оболочка загружает `.agents/.env` и экспортирует `GH_REPO`. Самостоятельные `get_repo_name.sh` и `get_repo_full_name.sh` вызывают только `repo_context.sh`. Он проверяет `TARGET_REPO`, `GITHUB_REPOSITORY`, `origin`, `GH_REPO`, затем настройки GitHub CLI. Если переменную `TARGET_REPO` задали без экспорта, дочерний процесс может заново выбрать `origin`, даже когда в текущей оболочке уже есть правильный `GH_REPO`.

В локальной копии с `origin` SPS расхождение воспроизводится без изменения настроек и запросов к GitHub.

```bash
env -u TARGET_REPO -u GITHUB_REPOSITORY -u GH_REPO bash -c '
  TARGET_REPO=demo/override
  source .claude/helpers/repo_context.sh
  resolve_repo_context
  echo "$TARGET_REPO_FULL_NAME ($TARGET_REPO_NAME)"
  .claude/helpers/get_repo_full_name.sh
  .claude/helpers/get_repo_name.sh
'
```

Первая строка вывода — `demo/override (override)`. Две следующие — `singlepagestartup/singlepagestartup` и `singlepagestartup`. Выбор каталога и выбор PR могут разойтись. В финале реализации `submit_pr_for_code_review.sh:20–24` уже передаёт `--repo "$TARGET_REPO_FULL_NAME"`, но этот шаг выполняется после публикации описания.

### Состав архива и принадлежность файлов

Снимок `b50d7d1d3c` содержит 84 файла вида `<номер>_description.md` непосредственно в `prs/`, от №136 до №547 с пропусками. Для каждого номера найден PR в репозитории SPS на GitHub. В том числе [№136](https://github.com/singlepagestartup/singlepagestartup/pull/136), [№138](https://github.com/singlepagestartup/singlepagestartup/pull/138) и [№140](https://github.com/singlepagestartup/singlepagestartup/pull/140) соответствуют локальным коммитам `29e96978d4`, `2d26f90483` и `b13a273275` по обновлению qs, Hono и Next.js.

После нормализации пробелов и переносов строк 63 текста совпадают полностью. Ещё в пяти случаях один текст целиком входит в другой. Для остальных 16 совпадает как минимум один фрагмент из 16 последовательных слов, уникальный среди 84 проверенных описаний GitHub. Сравнение отражает состояние GitHub на 20 декабря 2026 года. Если заменить архив текущими текстами из GitHub, у 21 документа изменится содержание.

В `plans/singlepagestartup/` уже есть 116 файлов. В корне `plans/` лежат четыре документа.

- Коммит `b800f499a3` добавил `self-contained-blocks-refactor.md`, `separation-of-concerns-decomposition.md` и `services-blog-storybook-migration.md`. Последние два ссылаются на прототип SPS.
- Коммит `a69107dd8e` добавил `social-profile-blog-articles.md` вместе с реализацией связи Social и Blog. В сентябрьском списке этого плана ещё нет.

### Какие ссылки зависят от расположения файлов

В таблице учтены только пути из `thoughts/` к существующим файлам на указанном коммите. В подсчёт входят Markdown-ссылки, пути в тексте и значения в таблице TSV.

| Вид ссылки                                       |   Строк | Файлов с упоминанием |
| ------------------------------------------------ | ------: | -------------------: |
| Путь от корня репозитория к описанию PR          |     105 |                   42 |
| Путь от корня к одному из двух упомянутых планов |      12 |                    3 |
| Относительная Markdown-ссылка на описание PR     |       8 |                    8 |
| Всего без повторного подсчёта файлов             | **125** |               **51** |

- В файле [`ISSUE-240-test-audit.tsv`](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-240-test-audit.tsv) из аудита №240 столбец «Обсуждение» содержит 56 ссылок на описания и 9 на план Social. Все 65 номеров строк находятся в пределах исходных файлов. Аудит есть в локальной `main`. В `origin/main` на `fe28cb14e3` его нет, и тот же поиск даёт 60 строк в 50 файлах.
- Восемь относительных ссылок находятся в отчёте о ходе №280 (строка 194), журналах №213, 280, 299, 369, 387, 524 и исследовании №369 (строка 134, фрагмент `#L34`). В числе 125 также учтены ссылка документа №243 на себя и историческая запись о №259 в журнале №267.
- Ещё **три ссылки ведут из перемещаемых файлов**. В описаниях №140 (строка 26) и №262 (строка 37) они открывают отчёты о проверках, в №325 (строка 51) выводят на раздел `#host-revalidation-secret` руководства по развёртыванию. Сейчас все три пути разрешаются. При добавлении уровня каталога без поправки относительных путей теряются все три цели.
- Журнал №227 (строка 63) и исследование №227 (строка 100) сообщают об отсутствии файла для №228. Такие записи, примеры с `<n>` и три сокращённых имени после №239 в `handoffs/singlepagestartup/general/2026-09-18_09-12-28_agents-pipeline-compaction.md:61` не входят в подсчёт. Замена всех вхождений без разбора меняет смысл исторических записей.

Для повторного подсчёта использован фиксированный коммит.

```bash
rev=b50d7d1d3c
git ls-tree "$rev:thoughts/shared/prs"
git ls-tree "$rev:thoughts/shared/plans"
git grep -nE '(thoughts/shared/|\.\./)prs/[0-9]+_description\.md|thoughts/shared/plans/(self-contained-blocks-refactor|separation-of-concerns-decomposition|services-blog-storybook-migration|social-profile-blog-articles)\.md' "$rev" -- thoughts
git grep -nE '\]\(\.\./' "$rev" -- ':(glob)thoughts/shared/prs/*.md' ':(glob)thoughts/shared/plans/*.md'
```

Третий запрос возвращает 127 строк до исключения двух записей о №228. Отдельная проверка целей по дереву Git даёт 45 разных существующих документов. Этот подсчёт не включает новые упоминания в самом исследовании.

### Что происходит при синхронизации

В опыте с Git 2.54.0 команда `git merge-tree --write-tree --merge-base=<дерево>` сравнивала временные деревья с отдельным индексом и хранилищем объектов. В копии дерева из 88 файлов под каждой категорией появился каталог SPS. В ней исправлены три относительные ссылки и ссылка №243 на себя. Эксперимент не менял рабочие файлы и ветки.

| Исходное состояние                                                         | Результат                                                    |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| В общей базе файла нет. Обе стороны добавили разные тексты по одному пути. | Git сообщает о конфликте `add/add`.                          |
| У проекта исходные файлы SPS без изменений.                                | Все 88 файлов оказываются в папках SPS.                      |
| Проект заменил текст унаследованного №259. SPS перенёс исходное описание.  | Конфликта нет. В каталоге SPS оказывается текст проекта.     |
| Проект добавил свой №9999 по старому правилу.                              | Конфликта нет. Новый файл остаётся непосредственно в `prs/`. |
| Проект записал свой №259 в `shop/`, сохранив унаследованный оригинал.      | Оба описания сохраняются в отдельных каталогах.              |

По [контракту миграций](../../../../.agents/contracts/engineering/downstream-migrations.md#write-the-instruction-while-the-context-exists) изменение правила записи и перенос архива требуют `Downstream-Impact: required`. Применимость зависит от собственных файлов, переопределений команды и ссылок проекта. Когда проект менял унаследованный файл, имя после слияния не доказывает авторство. Источники для сверки — обе версии до слияния, история файла и PR соответствующего репозитория. Проверяемый результат — сохранены оба текста, ссылки ведут к своим документам, повторная запись меняет только описание выбранного проекта. Обычная синхронизация не запускает `adapt-upstream`.

## Code References

- [Общая команда](../../../../.agents/workflows/engineering/utilities/describe_pr.md) — строки 30, 80 и 85 определяют путь. [Claude](../../../../.claude/commands/utilities/describe_pr.md) и [Codex](../../../../.codex/skills/describe-pr/SKILL.md) делегируют ей работу.
- [Загрузчик](../../../../.claude/helpers/load_config.sh) — строки 30–38 и 57–68. [Выбор репозитория](../../../../.claude/helpers/repo_context.sh) — строки 63–107. [Проверка проекта](../../../../.claude/helpers/validate_project_context.sh) — строки 17–25 и 44–58.
- [Проверка расположения исходников](../../../../tools/agents/code-placement.mjs) — строки 29–104. [Тесты на временных каталогах](../../../../tools/agents/code-placement.test.mjs) — строки 14–86.
- [Тесты GitHub Project](../../../../tools/singlepagestartup/github/project-item.test.mjs) — строки 178–193 и 300–309 проверяют совпадающие номера в разных репозиториях и расхождение метаданных.

## Architecture Documentation

В `thoughts/shared/` семь категорий. Только в `prs/` и `plans/` есть файлы непосредственно под категорией. Внутри папки репозитория встречаются дополнительные уровни. Примеры — `general/`, каталоги по номерам задач и материалы проверок. См. `.agents/workflows/engineering/create_handoff.md:15–24` и `.agents/workflows/engineering/utilities/post_commit_retro.md:93–102`. Общий шаблон находится выше категорий.

Проверка структуры каталогов выявила бы все 88 файлов и пропустила бы чужой текст, уже попавший в папку SPS. Существующий `validate_project_context.sh` сверяет метаданные задачи и журнала с GitHub Project. В `tools/agents/`, командах `package.json:63–79`, `project.json:33–51` и отслеживаемых GitHub Actions проверки расположения этих документов не найдено. Внешние правила GitHub не проверялись.

На Node 24.22.3 прошли все 14 тестов из `node --test tools/agents/code-placement.test.mjs tools/singlepagestartup/github/project-item.test.mjs`. Выбор файла для одноимённых PR эти наборы не проверяют.

## Historical Context (from thoughts/)

[Тикет](../../tickets/singlepage/ISSUE-267.md) от 19 сентября содержит 27 описаний и три плана. В [разборе от 18 декабря](2026-12-18-issue-triage.md) уже 81 описание. После ревизии `1d35c45db0` добавлены №533, 544 и 547. Указанный в тикете `create_worktree.md` удалён коммитом `7a30f53ecf`. Пример плана из этого файла отсутствует в текущем дереве.

## Related Research

- [Исследование №222](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-222.md) описывает выбор репозитория и роль адаптеров. Действующие пути указаны выше.
- [Исследование №201](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-201.md) и [план №201](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/plans/singlepage/ISSUE-201.md) ссылаются на план переноса страниц в Storybook.
- Отчёт [`ISSUE-240-test-audit.md`](https://github.com/singlepagestartup/singlepagestartup/blob/b2330c3c3ead401ff6edec0d31093712d3dcf5bd/thoughts/shared/research/singlepage/ISSUE-240-test-audit.md) объясняет назначение таблицы со ссылками на исходные обсуждения.

## Уточнённые границы №267

Проверка охватывает все семь категорий. Навигационные ссылки должны открывать прежние цели после переноса. Цитаты старых путей и ссылки на конкретные исторические ревизии сохраняют исходный смысл. Каждому дочернему репозиторию принадлежит собственный каталог `startup/`. Сценарий объединения архивов нескольких независимых дочерних проектов в одной папке в задачу не входит.
