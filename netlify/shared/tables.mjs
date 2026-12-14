// ワークマネージャー（work-management）のテーブル定義【第3版】（詳細設計書 第3版 4章・supabase/schema.sql と同じ内容）
// API（入力チェック・テーブル名の確認）と画面（変換・差分）の両方が読み込む。
export const APP_ID = 'work-management';

export const TABLES = [
  {
    "table": "work_management_projects",
    "label": "プロジェクト",
    "key": "projects",
    "kind": "list",
    "pk": [
      "id"
    ],
    "order": "sort_order",
    "columns": [
      {
        "name": "id",
        "field": "id",
        "type": "text",
        "nullable": false,
        "minLen": 1,
        "maxLen": 64
      },
      {
        "name": "sort_order",
        "field": null,
        "type": "integer",
        "nullable": false,
        "default": 0,
        "min": 0
      },
      {
        "name": "name",
        "field": "name",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "start",
        "field": "start",
        "type": "date",
        "nullable": true,
        "default": null
      },
      {
        "name": "end",
        "field": "end",
        "type": "date",
        "nullable": true,
        "default": null
      }
    ]
  },
  {
    "table": "work_management_tasks",
    "label": "タスク",
    "key": "tasks",
    "kind": "list",
    "pk": [
      "id"
    ],
    "order": "sort_order",
    "columns": [
      {
        "name": "id",
        "field": "id",
        "type": "text",
        "nullable": false,
        "minLen": 1,
        "maxLen": 64
      },
      {
        "name": "sort_order",
        "field": null,
        "type": "integer",
        "nullable": false,
        "default": 0,
        "min": 0
      },
      {
        "name": "project_id",
        "field": "projectId",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "title",
        "field": "title",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "assignee",
        "field": "assignee",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "due",
        "field": "due",
        "type": "date",
        "nullable": true,
        "default": null
      },
      {
        "name": "priority",
        "field": "priority",
        "type": "text",
        "nullable": false,
        "enum": [
          "高",
          "中",
          "低"
        ]
      },
      {
        "name": "status",
        "field": "status",
        "type": "text",
        "nullable": false,
        "enum": [
          "未着手",
          "進行中",
          "完了"
        ]
      }
    ]
  },
  {
    "table": "work_management_cases",
    "label": "テストケース",
    "key": "cases",
    "kind": "list",
    "pk": [
      "id"
    ],
    "order": "sort_order",
    "columns": [
      {
        "name": "id",
        "field": "id",
        "type": "text",
        "nullable": false,
        "minLen": 1,
        "maxLen": 64
      },
      {
        "name": "sort_order",
        "field": null,
        "type": "integer",
        "nullable": false,
        "default": 0,
        "min": 0
      },
      {
        "name": "no",
        "field": "no",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "title",
        "field": "title",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "steps",
        "field": "steps",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "expected",
        "field": "expected",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "priority",
        "field": "priority",
        "type": "text",
        "nullable": false,
        "enum": [
          "高",
          "中",
          "低"
        ]
      },
      {
        "name": "result",
        "field": "result",
        "type": "text",
        "nullable": false,
        "enum": [
          "未実施",
          "合格",
          "不合格",
          "保留"
        ]
      },
      {
        "name": "executed_at",
        "field": "executedAt",
        "type": "date",
        "nullable": true,
        "default": null
      }
    ]
  },
  {
    "table": "work_management_bugs",
    "label": "不具合",
    "key": "bugs",
    "kind": "list",
    "pk": [
      "id"
    ],
    "order": "sort_order",
    "columns": [
      {
        "name": "id",
        "field": "id",
        "type": "text",
        "nullable": false,
        "minLen": 1,
        "maxLen": 64
      },
      {
        "name": "sort_order",
        "field": null,
        "type": "integer",
        "nullable": false,
        "default": 0,
        "min": 0
      },
      {
        "name": "no",
        "field": "no",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "title",
        "field": "title",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "case_no",
        "field": "caseNo",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "severity",
        "field": "severity",
        "type": "text",
        "nullable": false,
        "enum": [
          "致命",
          "重大",
          "軽微"
        ]
      },
      {
        "name": "status",
        "field": "status",
        "type": "text",
        "nullable": false,
        "enum": [
          "未対応",
          "対応中",
          "解決済"
        ]
      },
      {
        "name": "created_at",
        "field": "createdAt",
        "type": "date",
        "nullable": true,
        "default": null
      }
    ]
  },
  {
    "table": "work_management_attendance",
    "label": "勤怠（1日1件）",
    "key": "attendance",
    "kind": "natural",
    "pk": [
      "date"
    ],
    "order": "sort_order",
    "columns": [
      {
        "name": "sort_order",
        "field": null,
        "type": "integer",
        "nullable": false,
        "default": 0,
        "min": 0
      },
      {
        "name": "date",
        "field": "date",
        "type": "date",
        "nullable": false
      },
      {
        "name": "start",
        "field": "start",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "end",
        "field": "end",
        "type": "text",
        "nullable": false,
        "default": ""
      },
      {
        "name": "break_min",
        "field": "breakMin",
        "type": "integer",
        "nullable": false,
        "default": 0
      },
      {
        "name": "note",
        "field": "note",
        "type": "text",
        "nullable": false,
        "default": ""
      }
    ]
  },
  {
    "table": "work_management_settings",
    "label": "設定・画面の状態",
    "key": null,
    "keys": [
      "project-cur",
      "project-view",
      "test-tab",
      "break-start",
      "standard-hours"
    ],
    "kind": "settings",
    "pk": [
      "key"
    ],
    "order": "key",
    "columns": [
      {
        "name": "key",
        "field": "key",
        "type": "text",
        "nullable": false,
        "pattern": "^[a-z0-9-]{1,40}$"
      },
      {
        "name": "value",
        "field": "value",
        "type": "jsonb",
        "nullable": false
      }
    ]
  }
];

export const tableByName = (name) => TABLES.find((t) => t.table === name);
