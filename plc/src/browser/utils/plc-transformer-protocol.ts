// plc-transformer-protocol.ts

import { PlcItem } from "../plc-data/plc-xml-parser";

export interface NodeTransformer {
    /** 匹配的 PlcItem 类型，如 'POU', 'Resource' */
    readonly type: string;
    
    /** * 将 PlcItem 及其 Metadata 转换为 XML 字符串
     * @param item 业务节点
     * @param depth 缩进深度
     * @param serializeChildren 辅助函数，用于递归处理子节点
     */
    serialize(item: PlcItem, depth: number, serializeChildren: (item: PlcItem, d: number) => string): string;

    /** * (可选) 也可以把解析逻辑放进来，实现对称性
     * parse(xmlData: any): any;
     */
}