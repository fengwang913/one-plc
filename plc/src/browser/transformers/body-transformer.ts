import { NodeTransformer } from './plc-transformer-protocol';
import { PlcItem } from '.././plc-data/plc-xml-parser';

export class BodyTransformer implements NodeTransformer {
    readonly type = 'POUBody';

    serialize(item: PlcItem, depth: number): string {
        const indent = '  '.repeat(depth);
        const lang = item.metadata?.language || 'ST';
        const code = item.bodyText || item.metadata?.content || '';
        
        let xml = `${indent}<body>\n`;
        xml += `${indent}  <${lang}>\n`;
        xml += `${indent}    <xhtml:p><![CDATA[${code}]]></xhtml:p>\n`;
        xml += `${indent}  </${lang}>\n`;
        xml += `${indent}</body>\n`;
        return xml;
    }
}