import * as React from '@theia/core/shared/react';
import { Card, Button, Space, Form, Select, Input, Divider } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
// 注意：确保你的 ClickEditableTable 路径正确
import { ClickEditableTable, EditableColumn } from '../../common/click-editable-table';

export const ModbusTypes = [
    'LOGGER', 'modbus_master', 'modbus_req', 'modbus_slave',
    'LOGLEVEL', 'MODBUS_TYPE', 'MODBUS_REQ_TYPE',
    'MODBUS_ARY_MASTER_BITS', 'MODBUS_ARY_MASTER_REGISTERS',
    'MODBUS_ARY_SLAVE_BITS', 'MODBUS_ARY_SLAVE_REGISTERS'
];

export const BaseTypes = [
    'BOOL', 'SINT', 'DINT', 'INT', 'LINT',
    'USINT', 'UINT', 'UDINT', 'ULINT',
    'BYTE', 'WORD', 'DWORD', 'LWORD',
    'REAL', 'LREAL', 'TIME', 'TOD', 'DT', 'DATE'
];

export enum CategoryFilter {
    All = 'All', Input = 'Input', Output = 'Output',
    InOut = 'InOut', Local = 'Local',
}

export const POUVariablesView = ({ node, onChange }: any) => {
    const item = node.item;
    const [form] = Form.useForm();
    
    // 确保数据源始终是一个数组
    const [dataSource, setDataSource] = React.useState<any[]>(item.metadata?.variables || []);

    // 使用 useRef 记录当前操作的节点 ID，用于判断是否切换了 POU
    const lastNodeId = React.useRef<string>("");

    // 当切换节点或外部数据变化时同步
    React.useEffect(() => {
        const incomingVars = item.metadata?.variables || [];
        
        // 1. 如果是切换了节点
        if (lastNodeId.current !== item.id) {
            console.log('🔄 [VariablesView] Node switched, updating UI for:', item.id);
            
            // 更新表格数据
            setDataSource(JSON.parse(JSON.stringify(incomingVars)));
            lastNodeId.current = item.id;

            // 🌟 关键：同步 Form 表单数据 (AntD 需要通过 setFieldsValue 驱动)
            form.setFieldsValue({
                returnType: item.metadata?.returnType || '',
                description: item.metadata?.description || '',
                categoryFilter: 'All'
            });
            return;
        }

        // 2. 如果是同一节点但变量长度变了（例如撤销操作）
        if (incomingVars.length !== dataSource.length) {
            setDataSource(JSON.parse(JSON.stringify(incomingVars)));
        }
    }, [item.id, item.metadata, form]);

    // 统一处理变更回传给 Manager
    const notifyChange = (currentVars: any[], currentFields: any) => {
        onChange?.({
            ...currentFields,
            variables: currentVars
        });
    };

    // 表格数据变化回调
    const handleDataChange = (newData: any[]) => {
        console.log('✍️ [Table Change] New count:', newData.length);
        setDataSource(newData);
        const currentFormValues = form.getFieldsValue();
        notifyChange(newData, currentFormValues);
    };

    // 表头表单变化回调
    const handleFormChange = (_: any, allValues: any) => {
        console.log('✍️ [Form Change] Metadata fields updated:', allValues);
        notifyChange(dataSource, allValues);
    };

    const addRow = () => {
        const newRow = {
            key: `var_${Date.now()}`,
            name: `Var_${dataSource.length}`,
            category: 'Local',
            type: 'BOOL',
            options: '',
            initialValue: '',
            documentation: ''
        };
        const nextData = [...dataSource, newRow];
        handleDataChange(nextData);
    };

    const columns: EditableColumn<any>[] = [
        { 
            title: '变量名', 
            dataIndex: 'name', 
            width: '20%', 
            editorType: 'input' 
        },
        { 
            title: '分类', 
            dataIndex: 'category', 
            width: '15%', 
            editorType: 'select', 
            options: [
                { label: 'Input', value: 'Input' },
                { label: 'Output', value: 'Output' },
                { label: 'InOut', value: 'InOut' },
                { label: 'Local', value: 'Local' },
                { label: 'External', value: 'External' }
            ]
        },
        { 
            title: '类型', 
            dataIndex: 'type', 
            width: '20%', 
            editorType: 'select', 
            options: BaseTypes.map(t => ({ label: t, value: t }))
        },
        { 
            title: '初始值', 
            dataIndex: 'initialValue', 
            width: '15%', 
            editorType: 'input' 
        },
        { 
            title: '选项', 
            dataIndex: 'options', 
            width: '15%', 
            editorType: 'input' 
        },
        { 
            title: '文档', 
            dataIndex: 'documentation', 
            width: '25%', 
            editorType: 'input' 
        }
    ];

    return (
        <div style={{ padding: '20px', height: '100%', overflowY: 'auto' }}>
            <Space direction="vertical" size="middle" style={{ display: 'flex' }}>
                <Card title="Variable Configuration" bordered={false} className="plc-detail-card">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                        
                        {/* 🌟 Return Type 区域：核心修复在于为 Form.Item 增加了 name 属性 */}
                        <div>
                            {/* <h3 style={{ margin: '0 0 16px 0', fontSize: '16px', color: '#2c3e50', fontWeight: 600 }}>Header Info</h3> */}
                            <Form 
                                form={form} 
                                layout="inline" 
                                style={{ width: '100%' }} 
                                onValuesChange={handleFormChange}
                            >
                                <Form.Item label="返回类型" name="returnType" style={{ flex: 2 }}>
                                    <Select 
                                        showSearch
                                        options={[{ label: '无 (None)', value: '' }, ...BaseTypes.map(t => ({ label: t, value: t }))]} 
                                        style={{ width: '100%' }}
                                    />
                                </Form.Item>
                                
                                <Form.Item label="描述" name="description" style={{ flex: 2 }}>
                                    <Input placeholder="输入描述" style={{ width: '100%' }} />
                                </Form.Item>
                                
                                <Form.Item label="类过滤器" name="categoryFilter" style={{ flex: 1 }}>
                                    <Select 
                                        options={Object.values(CategoryFilter).map(f => ({ label: f, value: f }))}
                                        style={{ width: '100%' }}
                                    />
                                </Form.Item>
                            </Form>
                        </div>

                        <Divider style={{ margin: '8px 0' }} />

                        {/* Local Variables 区域 */}
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                <h3 style={{ margin: 0, fontSize: '16px', color: '#2c3e50', fontWeight: 600 }}>Variables List</h3>
                                <Button type="primary" icon={<PlusOutlined />} onClick={addRow}>
                                    新增变量
                                </Button>
                            </div>
                            
                            <ClickEditableTable 
                                columns={columns} 
                                dataSource={dataSource} 
                                setDataSource={handleDataChange} 
                                rowKey="key" 
                                onDelete={(record) => handleDataChange(dataSource.filter(d => d.key !== record.key))}
                            />
                        </div>
                    </div>
                </Card>
            </Space>
        </div>
    );
};