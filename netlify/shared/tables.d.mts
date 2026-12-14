// tables.mjs の型（TypeScript から読み込むため）
import type { TableDef } from './schema.mjs'
export declare const APP_ID: string
export declare const TABLES: readonly TableDef[]
export declare function tableByName(name: string): TableDef | undefined
