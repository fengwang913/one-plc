import { NodeTransformer } from './plc-transformer-protocol';
import { PlcItem } from '.././plc-data/plc-xml-parser';

export class PouTransformer implements NodeTransformer {
    readonly type = 'POU';

    serialize(item: PlcItem, depth: number): string {
        const indent = '  '.repeat(depth);
        const pType = item.metadata?.pouType || 'program';
        
        console.group(`[Serialize] 🟦 POU: ${item.name} (${pType})`);
        
        let xml = `${indent}<pou name="${item.name}" pouType="${pType}">\n`;

        // 1. 处理 Interface (变量)
        const varNode = item.children?.find(c => c.type === 'POUVariables');
        if (varNode) {
            console.log(`- Found Interface variables`);
            xml += this.serializeInterface(varNode, depth + 1);
        }

        // 2. 处理 Body (逻辑代码)
        const bodyNode = item.children?.find(c => c.type === 'POUBody');
        if (bodyNode) {
            const lang = bodyNode.metadata?.language || 'ST';
            const code = bodyNode.bodyText || bodyNode.metadata?.content || '';
            console.log(`- Found Body (${lang}), code length: ${code.length}`);
            
            xml += `${indent}  <body>\n`;
            xml += `${indent}    <${lang}>\n`;
            xml += `${indent}      <xhtml:p><![CDATA[${code}]]></xhtml:p>\n`;
            xml += `${indent}    </${lang}>\n`;
            xml += `${indent}  </body>\n`;
        }

        xml += `${indent}</pou>\n`;
        console.groupEnd();
        return xml;
    }

    private serializeInterface(item: PlcItem, depth: number): string {
        const indent = '  '.repeat(depth);
        let xml = `${indent}<interface>\n`;
        
        const vars = item.metadata?.variables || [];
        const groups: Record<string, any[]> = {};
        
        // 映射 UI category 到 XML 标签
        const catMap: Record<string, string> = {
            'Input': 'inputVars', 'Output': 'outputVars', 'Local': 'localVars'
        };

        vars.forEach(v => {
            const tag = catMap[v.category] || 'localVars';
            if (!groups[tag]) groups[tag] = [];
            groups[tag].push(v);
        });

        Object.entries(groups).forEach(([tag, list]) => {
            xml += `${indent}  <${tag}>\n`;
            list.forEach(v => {
                xml += `${indent}    <variable name="${v.name}">\n`;
                xml += `${indent}      <type><${(v.type || 'INT').toUpperCase()}/></type>\n`;
                xml += `${indent}    </variable>\n`;
            });
            xml += `${indent}  </${tag}>\n`;
        });

        xml += `${indent}</interface>\n`;
        return xml;
    }
}