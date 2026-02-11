import * as React from '@theia/core/shared/react';
import { Card, Divider } from 'antd';
import { Form, Input, Select, Button, Table } from 'antd';
import type { ColumnType } from 'antd/es/table';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';

// Task主配置类型
interface TaskConfig {
  name: string;
  priority: string;
  taskType: string;
  interval: string;
}

// POU子项类型
interface PouItem {
  key: string;
  item: string;
  valid: string;
}

export const TaskView = ({ node, onChange }: any) => {
  if (!node) {
    return <div>Loading node data...</div>;
  }
  const data = node.item || node.data || {};
  const [form] = Form.useForm();
  const item = node?.item;

  // ✅ 关键：当 node 改变时，手动同步表单数据
  React.useEffect(() => {
        if (item) {
            form.setFieldsValue({
                name: item.name,
                priority: item.metadata?.priority || '1',
                taskType: item.metadata?.taskType || 'CYCLIC',
                interval: item.metadata?.interval || '2000'
            });
        }
    }, [node, item, form]); // 监听 node 的变化
    
  if (!item) return null;

  // 初始化Task主配置
  const initialConfig: TaskConfig = {
      name: data.name || 'MainTask',
      priority: data.metadata?.priority || '1',
      taskType: data.metadata?.taskType || 'CYCLIC',
      interval: data.metadata?.interval || 'T#20ms'
    };

  // 初始化POU子表格数据
  const initialPouItems: PouItem[] = (data.pouItems || [
    { key: `pou_${Date.now()}`, item: 'POU1', valid: 'Valid' }
  ]);
  const [pouItems, setPouItems] = React.useState<PouItem[]>(initialPouItems);

  // POU子表格列配置（点击单元格编辑）
  const pouColumns: ColumnType<PouItem>[] = [
    {
      title: 'Items',
      dataIndex: 'item',
      width: '40%',
      onCell: (record: PouItem) => ({
        onClick: () => handleCellEdit(record, 'item')
      }),
      render: (text: string, record: PouItem) => 
        isEditing(record, 'item') ? (
          <Input
            value={text}
            onChange={(e:any) => handleValueChange(record, 'item', e.target.value)}
            onBlur={() => saveEdit()}
            autoFocus
            style={{ margin: '-5px 0', width: '100%' }}
          />
        ) : (
          <span>{text}</span>
        )
    },
    {
      title: 'Valid',
      dataIndex: 'valid',
      width: '40%',
      onCell: (record: PouItem) => ({
        onClick: () => handleCellEdit(record, 'valid')
      }),
      render: (text: string, record: PouItem) => 
        isEditing(record, 'valid') ? (
          <Select
            value={text}
            options={[{ label: 'Valid', value: 'Valid' }, { label: 'Invalid', value: 'Invalid' }]}
            onChange={(value) => handleValueChange(record, 'valid', value)}
            onBlur={() => saveEdit()}
            style={{ margin: '-5px 0', width: '100%' }}
            autoFocus
          />
        ) : (
          <span>{text}</span>
        )
    },
    {
      title: '',
      width: '20%',
      render: (_: any, record: PouItem) => (
        <Button
          type="text"
          icon={<DeleteOutlined />}
          danger
          onClick={() => handleDeletePou(record)}
          size="small"
        />
      )
    }
  ];

  // 编辑状态管理
  const [editingState, setEditingState] = React.useState<{
    key: string;
    field: keyof PouItem;
  // eslint-disable-next-line no-null/no-null
  } | null>(null);
  const isEditing = (record: PouItem, field: keyof PouItem) => 
    editingState?.key === record.key && editingState?.field === field;

  // 单元格编辑逻辑
  const handleCellEdit = (record: PouItem, field: keyof PouItem) => {
    setEditingState({ key: record.key, field });
  };
  const handleValueChange = (record: PouItem, field: keyof PouItem, value: string) => {
    setPouItems(pouItems.map(item => 
      item.key === record.key ? { ...item, [field]: value } : item
    ));
  };
  const saveEdit = () => {
    // eslint-disable-next-line no-null/no-null
    setEditingState(null);
  };

  // POU子项操作
  const addPouItem = () => {
    setPouItems([...pouItems, {
      key: `pou_${Date.now()}`,
      item: '',
      valid: 'Valid'
    }]);
  };
  const handleDeletePou = (record: PouItem) => {
    setPouItems(pouItems.filter(item => item.key !== record.key));
  };

  return (
    <div style={{ padding: '16px', width: '100%' }}>
      <Card style={{ borderRadius: '8px', padding: '20px', boxShadow: '0 2px 8px rgba(0,0,0,0.08)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Task配置标题 */}
          <h3 style={{ margin: 0, fontSize: '18px', color: '#2c3e50' }}>
            Task Configuration
          </h3>

          {/* Task主配置表单 */}
          <Form
            form={form}
            initialValues={initialConfig}
            layout="vertical"
            style={{ width: '100%' }}
            onValuesChange={(changedValues, allValues) => {
                console.log("[TaskView] allValues changed:", allValues);
                console.log("[TaskView] changedValues changed:", changedValues);
                onChange({
                    name: allValues.name,
                    // 将其他字段放入 metadata
                    metadata: {
                        ...item.metadata,
                        ...allValues
                    }
                });
            }}
          >
            <Form.Item
              label={<span>Name<span style={{ color: 'red' }}>*</span></span>}
              name="name"
              rules={[{ required: true, message: '请输入Task名称' }]}
            >
              <Input style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item
              label={<span>Priority<span style={{ color: 'red' }}>*</span></span>}
              name="priority"
              rules={[{ required: true, message: '请选择优先级' }]}
            >
              <Select
                options={Array.from({ length: 8 }, (_, i) => ({
                  label: (i+1).toString(),
                  value: (i+1).toString()
                }))}
                style={{ width: '100%' }}
              />
            </Form.Item>

            <Form.Item
              label={<span>TaskType<span style={{ color: 'red' }}>*</span></span>}
              name="taskType"
              rules={[{ required: true, message: '请选择Task类型' }]}
            >
              <Select
                options={[
                  { label: 'CYCLIC', value: 'CYCLIC' },
                  { label: 'ON_EVENT', value: 'ON_EVENT' },
                  { label: 'MANUAL', value: 'MANUAL' }
                ]}
                style={{ width: '100%' }}
              />
            </Form.Item>

            <Form.Item
              label="Interval(ms)"
              name="interval"
            >
              <Input style={{ width: '100%' }} />
            </Form.Item>
          </Form>

          <Divider style={{ margin: '8px 0' }} />

          {/* POU子表格区域 */}
          <div style={{ width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{ margin: 0, fontSize: '16px', color: '#2c3e50' }}>POUs</h4>
              <Button
                type="default"
                icon={<PlusOutlined />}
                size="small"
                onClick={addPouItem}
              >
                Add to POUs
              </Button>
            </div>

            <Table
              columns={pouColumns}
              dataSource={pouItems}
              rowKey="key"
              bordered
              pagination={false}
              style={{ width: '100%' }}
              size="small"
            />
          </div>
        </div>
      </Card>
    </div>
  );
};
