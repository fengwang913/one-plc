import { NodeTransformer } from './plc-transformer-protocol';
import { PlcItem } from '.././plc-data/plc-xml-parser';

export class VariablesTransformer implements NodeTransformer {
    readonly type = 'POUVariables';

    serialize(item: PlcItem, depth: number): string {
        const vars = item.metadata?.variables || [];
        if (vars.length === 0) return '';

        const indent = '  '.repeat(depth);
        let xml = `${indent}<interface>\n`;

        const returnType = item.metadata?.returnType;
        if (returnType) {
            xml += `${indent}  <returnType>\n`;
            xml += `${indent}    <${returnType.toUpperCase()}/>\n`;
            xml += `${indent}  </returnType>\n`;
        }

        // 按照 PLC 标准分组 (LocalVars, InputVars 等)
        const grouped: Record<string, any[]> = {};
        vars.forEach(v => {
            const groupName = v.category === 'Input' ? 'inputVars' : 
                             v.category === 'Output' ? 'outputVars' : 'localVars';
            if (!grouped[groupName]) grouped[groupName] = [];
            grouped[groupName].push(v);
        });

        Object.entries(grouped).forEach(([tag, list]) => {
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