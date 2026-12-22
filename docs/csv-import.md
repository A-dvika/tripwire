# Importing your own history (CSV)

Paste or upload a CSV of past work. Header names are case-insensitive; aliases in brackets. Row 1 is the header, so the first data row is "row 2" in skip messages.

| Column | Aliases | Notes |
|---|---|---|
| `key` | `id` | Optional. Defaults to `CSV-<row>`. Duplicate ids are skipped. |
| `title` | `summary`, `name` | Required. |
| `components` | `component` | Split on `;` or `\|`. |
| `type` | `issuetype` | e.g. `epic`. |
| `planned_days` | `planned` | Positive number. |
| `actual_days` | `actual` | Positive number; blank = not finished. |
| `start`, `due`, `resolved` | `start_date`; `due_date`, `duedate`; `resolution_date` | `YYYY-MM-DD`. Used when `planned_days`/`actual_days` are blank: planned = due - start, actual = resolved - start (min 1 day). |
| `status` | `outcome` | `cancelled`, `won't do`, `declined`, `abandoned` -> cancelled. `open`, `in progress`, `todo` -> open. |
| `miss_reasons` | `reasons`, `labels` | Why it slipped; split on `;` or `\|`. |

Per row you need `title` plus either `planned_days` or `start`+`due`. A row with no actual days and no resolved date is `open` (ignored by forecasts). Rows that cannot be used are skipped and listed with a reason; nothing is dropped silently.

Limits: 5000 data rows, 1 MB. Quoted fields, `""` escapes, embedded commas/newlines, CRLF and a UTF-8 BOM are supported.

See `docs/sample-history.csv` for a 30-row fictional example.
