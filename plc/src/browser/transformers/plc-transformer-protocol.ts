import { PlcItem } from '.././plc-data/plc-xml-parser';

export interface NodeTransformer {
    readonly type: string;
    /** 将 serializeChildren 改为可选参数 */
    serialize(
        item: PlcItem, 
        depth: number, 
        serializeChildren?: (parent: PlcItem, d: number) => string
    ): string;
}