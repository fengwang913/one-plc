import { NodeTransformer } from './plc-transformer-protocol';
import { PlcItem } from '../plc-data/plc-xml-parser';

export class ResourceTransformer implements NodeTransformer {
    readonly type = 'Resource';

    serialize(item: PlcItem, depth: number): string {
        const indent = '  '.repeat(depth);
        let xml = `${indent}<resource name="${item.name}">\n`;

        // 1. 查找所有 Task
        const allTasks = this.collectNodesByType(item, 'Task');
        
        allTasks.forEach(task => {
            const tIndent = '  '.repeat(depth + 1);
            // ✨ 关键点：在 Task 内部递归查找 POUInstance (防止被 Folder 阻断)
            const instances = this.collectNodesByType(task, 'POUInstance');

            if (instances.length === 0) {
                // 没有实例，输出自闭合标签
                xml += `${tIndent}<task name="${task.name}" priority="${task.metadata?.priority || 0}" interval="${task.metadata?.interval || 'T#20ms'}"/>\n`;
            } else {
                // 有实例，输出完整标签
                xml += `${tIndent}<task name="${task.name}" priority="${task.metadata?.priority || 0}" interval="${task.metadata?.interval || 'T#20ms'}">\n`;
                instances.forEach(ins => {
                    xml += `${tIndent}  <pouInstance name="${ins.name}" typeName="${ins.metadata?.typeName || 'program0'}"/>\n`;
                });
                xml += `${tIndent}</task>\n`;
            }
        });

        // 2. 查找 Resource 级别的全局变量
        const globalNode = item.children?.find(c => c.type === 'GlobalVars');
        if (globalNode && globalNode.metadata?.variables) {
            xml += this.renderPureGlobalVars(globalNode.metadata.variables, depth + 1);
        }

        xml += `${indent}</resource>\n`;
        return xml;
    }

    // 通用的全局变量渲染逻辑
    renderPureGlobalVars(vars: any[], depth: number): string {
        const indent = '  '.repeat(depth);
        if (!vars || vars.length === 0) return '';
        
        let xml = `${indent}<globalVars>\n`;
        vars.forEach(v => {
            xml += `${indent}  <variable name="${v.name}">\n`;
            // --- 关键修改点：将 <type> 展开 ---
            xml += `${indent}    <type>\n`;
            xml += `${indent}      <${(v.type || 'INT').toUpperCase()}/>\n`;
            xml += `${indent}    </type>\n`;
            // ------------------------------
            xml += `${indent}  </variable>\n`;
        });
        xml += `${indent}</globalVars>\n`;
        return xml;
    }

    // 强大的递归搜索工具
    private collectNodesByType(parent: PlcItem, type: string): PlcItem[] {
        let results: PlcItem[] = [];
        if (parent.children) {
            for (const child of parent.children) {
                if (child.type === type) {
                    results.push(child);
                }
                // 继续向深层搜索（例如穿过 Folder）
                results = results.concat(this.collectNodesByType(child, type));
            }
        }
        return results;
    }
}