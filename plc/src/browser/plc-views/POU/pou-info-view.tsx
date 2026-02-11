import * as React from '@theia/core/shared/react';
import { Card, Form, Input, Select, Typography, Divider } from 'antd';

const { Title } = Typography;
const { TextArea } = Input;

export const PouInfoView = ({ node, onChange }: any) => {
    const [form] = Form.useForm();
    const item = node.item; // 拿到实体数据

    // 当切换节点时，重置表单值
    React.useEffect(() => {
        form.setFieldsValue({
            name: item.name,
            pouType: item.metadata?.pouType || 'Program',
            language: item.metadata?.language || 'ST',
            description: item.metadata?.description || ''
        });
    }, [item, form]);

    const onValuesChange = (_: any, allValues: any) => {
        onChange?.(allValues); // 回传给 Manager 更新内存模型
    };

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }}>
            <Card bordered={false} className="plc-detail-card">
                <Title level={4} style={{ marginBottom: 24 }}>POU Property Configuration</Title>
                <Form
                    form={form}
                    layout="vertical"
                    onValuesChange={onValuesChange}
                    initialValues={{ name: item.name }}
                >
                    <Form.Item name="name" label="Name" rules={[{ required: true }]}>
                        <Input placeholder="Enter POU name" />
                    </Form.Item>

                    <div style={{ display: 'flex', gap: '16px' }}>
                        <Form.Item name="pouType" label="POU Type" style={{ flex: 1 }}>
                            <Select options={[
                                { label: 'Program', value: 'Program' },
                                { label: 'Function Block', value: 'FunctionBlock' },
                                { label: 'Function', value: 'Function' }
                            ]} />
                        </Form.Item>

                        <Form.Item name="language" label="Language" style={{ flex: 1 }}>
                            <Select options={[
                                { label: 'ST (Structured Text)', value: 'ST' },
                                { label: 'LD (Ladder Diagram)', value: 'LD' },
                                { label: 'FBD (Function Block Diagram)', value: 'FBD' }
                            ]} />
                        </Form.Item>
                    </div>

                    <Divider />

                    <Form.Item name="description" label="Description (Documentation)">
                        <TextArea rows={4} placeholder="Describe the purpose of this POU..." />
                    </Form.Item>
                </Form>
            </Card>
        </div>
    );
};