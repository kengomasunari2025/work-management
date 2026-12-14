// schema.mjs の型（TypeScript から読み込むため）
export type ColType = 'text' | 'integer' | 'bigint' | 'numeric' | 'boolean' | 'date' | 'timestamptz' | 'jsonb' | 'jsonb_array' | 'jsonb_object'
export interface ColumnDef {
  name: string
  /** 画面データの項目名。null は配列の位置（sort_order）、'*' は値だけの配列の要素 */
  field: string | null
  type: ColType
  nullable: boolean
  default?: unknown
  enum?: readonly (string | number)[]
  min?: number
  max?: number
  minLen?: number
  maxLen?: number
  pattern?: string
}
export type TableKind = 'list' | 'natural' | 'seq' | 'single' | 'settings'
export interface TableDef {
  table: string
  label: string
  /** usePersisted のキー。settings テーブルは null */
  key: string | null
  /** settings テーブルが受け持つキー */
  keys?: readonly string[]
  /** キーの値の中で、配列がある場所（例：slideshow の slides）。無ければ値そのものが配列 */
  field?: string
  /** settings に保存するとき、値から外す項目（例：{ slideshow: 'slides' }） */
  omit?: Readonly<Record<string, string>>
  /** 空にしたことを settings に残すキー（初期値が空でない一覧） */
  emptyMarkers?: readonly string[]
  kind: TableKind
  /** user_id を除いた主キー */
  pk: readonly string[]
  /** 読み込みの並び順の列（無ければ null） */
  order: string | null
  columns: readonly ColumnDef[]
}
export type Row = Record<string, unknown>
export declare const MAX_ROW_BYTES: number
export declare function rowBytes(row: unknown): number
export declare function checkValue(col: ColumnDef, v: unknown): string | null
export declare function checkRow(def: TableDef, row: unknown): { column?: string; message: string; tooLarge?: boolean } | null
export declare function fillDefaults(def: TableDef, row: Row): Row
export declare function rowKey(def: TableDef, row: Row): string
