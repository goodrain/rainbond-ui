import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  notification,
  Radio,
  Row,
  Select,
  AutoComplete,
  Slider
} from 'antd';
import { connect } from 'dva';
import { Link } from 'dva/router';
import React, { Fragment, PureComponent } from 'react';
import { formatMessage } from '@/utils/intl';
import Port from '../../components/Port';
import appUtil from '../../utils/app';
import globalUtil from '../../utils/global';
import roleUtil from '../../utils/role';
import sourceUtil from '../../utils/source';
import cookie from '@/utils/cookie';
import CodeBuildConfig from '../CodeBuildConfig';
import PriceCard from '../../components/PriceCard';
import handleAPIError from '../../utils/error';
import {
  findVolumeOptionByType,
  resolveVMStorageAccessMode
} from '../../utils/vmVolumeOptions';
import buildEnvHelpers from '../CodeBuildConfig/buildEnvHelpers';
import styles from './setting.less';

const { mergeCreateRuntimeInfo } = buildEnvHelpers;

const RadioButton = Radio.Button;
const RadioGroup = Radio.Group;
const { Option } = Select;
const SOURCE_BUILD_CONFIG_KEY = 'source_build_config';
const DEFAULT_VM_MEMORY_MB = 1024 * 8;
const DEFAULT_VM_CPU_MILLICORES = 4000;
const DEFAULT_VM_DISK_GB = 30;

const normalizeVmServiceResources = service => {
  const minMemory = Number(service && service.min_memory);
  const minCpu = Number(service && service.min_cpu);
  const diskCap = Number(service && service.disk_cap);

  return {
    minMemory: minMemory > 0 ? minMemory : DEFAULT_VM_MEMORY_MB,
    minCpu: minCpu > 0 ? minCpu : DEFAULT_VM_CPU_MILLICORES,
    diskCap: diskCap > 0 ? diskCap : DEFAULT_VM_DISK_GB
  };
};

const readSourceBuildConfig = () => {
  if (typeof window === 'undefined' || !window.sessionStorage) {
    return null;
  }
  const config = window.sessionStorage.getItem(SOURCE_BUILD_CONFIG_KEY);
  return config ? JSON.parse(config) : null;
};
@connect(null, null, null, { withRef: true })
@Form.create()
// 基础信息设置
class BaseInfo extends PureComponent {
  constructor(props) {
    super(props);
    const methods = props.appDetail && props.appDetail.service && props.appDetail.service.extend_method || 'stateless_multiple'
    this.state = {
      memoryList: [
        {
          text: '64M',
          value: 64
        },
        {
          text: '128M',
          value: 128
        },
        {
          text: '256M',
          value: 256
        },
        {
          text: '512M',
          value: 512
        },
        {
          text: '1G',
          value: 1024
        },
        {
          text: '2G',
          value: 1024 * 2
        },
        {
          text: '4G',
          value: 1024 * 4
        },
        {
          text: '8G',
          value: 1024 * 8
        },
        {
          text: '16G',
          value: 1024 * 16
        }
      ],
      is_flag: false,
      method: false,
      memory: false,
      cpu: false,
      isComponentType: methods !== 'stateless_multiple',
      isMemory: props.appDetail.service.min_memory !== 0,
      isCpu: props.appDetail.service.min_cpu !== 0,
      setUnit: (props.appDetail.service.min_memory % 1024 === 0) ? 'G' : 'M',
      memorySliderMin: 1,
      memorySliderMax: 8,
      cpuSliderMin: 1,
      cpuSliderMax: 7,
      memoryMarks: {
        1: '128M',
        2: '256M',
        3: '512M',
        4: '1G',
        5: '2G',
        6: '4G',
        7: '8G',
        8: '16G'
      },
      memoryMarksObj: {
        128: 1,
        256: 2,
        512: 3,
        1024: 4,
        2048: 5,
        4096: 6,
        8192: 7,
        16384: 8
      },
      cpuMarks: {
        1: '100m',
        2: '250m',
        3: '500m',
        4: '1Core',
        5: '2Core',
        6: '4Core',
        7: '8Core',
      },
      cpuMarksObj: {
        100: 1,
        250: 2,
        500: 3,
        1000: 4,
        2000: 5,
        4000: 6,
        8000: 7,
      },
      cpuValue: 0,
      memoryValue: 0,
      isCustomMemory: false,
      isCustomCpu: false,
      customMemoryValue: '',
      customCpuValue: '',
      customMemoryUnit: 'GB', // 默认单位为GB
      customMemoryError: '' // 内存输入错误信息
    };
  }
  componentDidMount() {
    const { onRefCpu, appDetail, showEnterprisePlugin } = this.props
    if (!showEnterprisePlugin) {
      this.setState({
        memoryMarks: { 0: formatMessage({ id: 'appOverview.no_limit' }), ...this.state.memoryMarks, 9:'32G', 10: '自定义' },
        cpuMarks: { 0: formatMessage({ id: 'appOverview.no_limit' }), ...this.state.cpuMarks, 8:'16Core', 9: '自定义' },
        memoryMarksObj: { 0: 0, ...this.state.memoryMarksObj, 32768: 9, 'custom': 10 },
        cpuMarksObj: { 0: 0, ...this.state.cpuMarksObj, 16000: 8, 'custom': 9 },
        memorySliderMax: 10,
        memorySliderMin: 0,
        cpuSliderMax: 9,
        cpuSliderMin: 0
      })
    }
    setTimeout(() => {
      const memoryValue = this.checkNum(appDetail.service.min_memory, 'memory');
      const cpuValue = this.checkNum(appDetail.service.min_cpu, 'cpu');
      const isCustomMemory = memoryValue === 10;
      const isCustomCpu = cpuValue === 9;

      // 智能选择内存单位
      let memoryUnit = 'MB';
      let memoryDisplayValue = '';
      if (isCustomMemory && appDetail.service.min_memory > 0) {
        const memoryValueRaw = appDetail.service.min_memory;
        if (memoryValueRaw >= 1024) {
          const gbValue = memoryValueRaw / 1024;
          // 如果GB值是整数或者小数位不超过2位的简单小数，使用GB
          if (Number.isInteger(gbValue) || parseFloat(gbValue.toFixed(2)) === gbValue) {
            memoryUnit = 'GB';
            memoryDisplayValue = gbValue.toString();
          } else {
            memoryUnit = 'MB';
            memoryDisplayValue = memoryValueRaw.toString();
          }
        } else {
          memoryUnit = 'MB';
          memoryDisplayValue = memoryValueRaw.toString();
        }
      }

      this.setState({
        cpuValue: cpuValue,
        memoryValue: memoryValue,
        isCustomMemory: isCustomMemory,
        isCustomCpu: isCustomCpu,
        customMemoryValue: memoryDisplayValue,
        customCpuValue: isCustomCpu ? (appDetail.service.min_cpu / 1000).toString() : '',
        customMemoryUnit: memoryUnit
      })
    }, 10)
    if (onRefCpu) {
      this.props.onRefCpu(this)
    }
  }

  handleSubmitCpu = beforeSubmit => {
    const { memoryMarksObj, cpuMarksObj, isCustomMemory, isCustomCpu, customMemoryValue, customCpuValue, customMemoryUnit } = this.state
    const { form, onSubmit } = this.props;

    // 如果是自定义内存，先进行验证
    if (isCustomMemory) {
      if (!this.validateCustomMemory()) {
        // 验证失败，返回 false
        return Promise.resolve(false);
      }
    }

    return new Promise(resolve => {
      form.validateFields(async (err, fieldsValue) => {
        if (!err && onSubmit && fieldsValue) {
        // 处理自定义内存值
        if (isCustomMemory) {
          // 再次验证以确保数据有效
          if (!this.validateCustomMemory()) {
            resolve(false);
            return;
          }
          const memValue = parseFloat(customMemoryValue);
          // 根据单位转换为MB
          fieldsValue.min_memory = customMemoryUnit === 'GB' ? memValue * 1024 : memValue;
        } else {
          Object.keys(memoryMarksObj).forEach(item => {
            if (memoryMarksObj[item] == fieldsValue.min_memory) {
              fieldsValue.min_memory = item
            }
          })
        }

        // 处理自定义CPU值
        if (isCustomCpu) {
          if (customCpuValue && customCpuValue !== '') {
            fieldsValue.min_cpu = parseFloat(customCpuValue) * 1000; // 转换Core为m
          } else {
            notification.warning({ message: '请输入自定义CPU值' });
            resolve(false);
            return;
          }
        } else {
          Object.keys(cpuMarksObj).forEach(item => {
            if (cpuMarksObj[item] == fieldsValue.min_cpu) {
              fieldsValue.min_cpu = item
            }
          })
        }
        
        if (!fieldsValue.extend) {
          fieldsValue.extend_method = 'stateless_multiple'
        }
        if (beforeSubmit && beforeSubmit(fieldsValue) === false) {
          resolve(false);
          return;
        }
        try {
          const result = await onSubmit(fieldsValue);
          resolve(result !== false);
        } catch (error) {
          resolve(false);
        }
        } else {
          resolve(false);
        }
      });
    });
  };

  onChecks = (e) => {
    const { appDetail, handleBuildSwitch } = this.props;
    const {
      extend_method: extendMethod,
    } = appDetail.service;
    if (e.target.value !== extendMethod) {
      this.setState({
        method: true
      }, () => {
        this.handleSwitch()
      })
    } else {
      this.setState({
        method: false
      }, () => {
        this.handleSwitch()
      })
    }
    if (e.target.value === 'cronjob') {
      this.setState({
        is_flag: true
      })
    } else {
      this.setState({
        is_flag: false
      })
    }
  }

  RadioGroupChange = (e) => {
    const { appDetail } = this.props;
    const {
      min_memory: minMemory,
    } = appDetail.service;
    if (e.target.value != minMemory) {
      this.setState({
        memory: true
      }, () => {
        this.handleSwitch()
      })
    } else {
      this.setState({
        memory: false
      }, () => {
        this.handleSwitch()
      })
    }
  }
  inputChange = (e) => {
    const { appDetail } = this.props;
    const {
      min_cpu: minCpu
    } = appDetail.service;
    if (e.target.value != minCpu) {
      this.setState({
        cpu: true
      }, () => {
        this.handleSwitch()
      })
    } else {
      this.setState({
        cpu: false
      }, () => {
        this.handleSwitch()
      })
    }
  }
  handleSwitch = () => {
    const { handleBuildSwitch } = this.props
    const { method, memory, cpu } = this.state;
    handleBuildSwitch((method || memory || cpu))
  }
  selectAfterChange = (val) => {
    this.setState({
      setUnit: val
    })
  }
  // 组件类型
  RadioChangeComponentType = (e) => {
    if (!e.target.value) {
      this.setState({
        is_flag: false
      })
    }
    this.setState({
      isComponentType: e.target.value
    })
  }
  // CPU
  RadioGroupChangeCpu = (e) => {
    this.setState({
      isCpu: e.target.value
    })
  }
  // 内存
  RadioGroupChangeMemory = (e) => {
    this.setState({
      isMemory: e.target.value
    })
  }
  handleMemoryChange = (value) => {
    const memoryToCpuMap = {
      0: 0,
      1: 1,
      2: 1,
      3: 2,
      4: 3,
      5: 4,
      6: 5,
      7: 6,
      8: 7,
      9: 8,
      10: 9  // 自定义选项对应的CPU值
    };
    const newCpuValue = memoryToCpuMap[value] !== undefined ? memoryToCpuMap[value] : 8;
    const isCustom = value === 10;
    this.setState({
      memoryValue: value,
      cpuValue: newCpuValue,
      isCustomMemory: isCustom,
      isCustomCpu: isCustom  // 当选择自定义内存时，CPU也自动变为自定义
    }, () => {
      // 更新表单中的 CPU 值
      const { form } = this.props;
      form.setFieldsValue({
        min_cpu: newCpuValue
      });
    });
  }
  handleCpuChange = (value) => {
    const isCustom = value === 9;
    this.setState({
      cpuValue: value,
      isCustomCpu: isCustom
    });
  }
  
  handleCustomMemoryChange = (e) => {
    const value = e.target.value;

    // 实时更新输入值，验证在 validateCustomMemory 中处理
    this.setState({
      customMemoryValue: value,
      customMemoryError: '' // 清除错误信息
    });
  }

  // 验证自定义内存值
  validateCustomMemory = () => {
    const { customMemoryValue, customMemoryUnit } = this.state;

    // 如果为空，显示错误
    if (!customMemoryValue || customMemoryValue === '') {
      this.setState({
        customMemoryError: '请输入内存值'
      });
      return false;
    }

    const numValue = parseFloat(customMemoryValue);

    // 验证是否为有效数字
    if (isNaN(numValue)) {
      this.setState({
        customMemoryError: '请输入有效的数字'
      });
      return false;
    }

    // 不允许负数或零
    if (numValue <= 0) {
      this.setState({
        customMemoryError: '内存值必须大于0'
      });
      return false;
    }

    // MB单位时必须是整数
    if (customMemoryUnit === 'MB') {
      if (!Number.isInteger(numValue)) {
        this.setState({
          customMemoryError: 'MB单位时请输入整数'
        });
        return false;
      }
      if (numValue < 1) {
        this.setState({
          customMemoryError: 'MB单位时最小值为 1 MB'
        });
        return false;
      }
      if (numValue > 1048576) {
        this.setState({
          customMemoryError: '内存不能超过 1048576 MB'
        });
        return false;
      }
    }

    // GB单位时的验证
    if (customMemoryUnit === 'GB') {
      if (numValue < 1) {
        this.setState({
          customMemoryError: 'GB单位时最小值为 1 GB'
        });
        return false;
      }
      if (numValue > 1024) {
        this.setState({
          customMemoryError: '内存不能超过 1024 GB'
        });
        return false;
      }
    }

    // 验证通过
    this.setState({
      customMemoryError: ''
    });
    return true;
  }

  // 内存单位切换处理
  handleMemoryUnitChange = (value) => {
    const { customMemoryValue, customMemoryUnit } = this.state;

    // 如果有输入值，进行单位转换
    if (customMemoryValue && customMemoryValue !== '') {
      const numValue = parseFloat(customMemoryValue);
      let convertedValue = '';

      if (customMemoryUnit === 'GB' && value === 'MB') {
        // GB 转换为 MB
        convertedValue = (numValue * 1024).toString();
      } else if (customMemoryUnit === 'MB' && value === 'GB') {
        // MB 转换为 GB
        const gbValue = numValue / 1024;
        // 保留最多2位小数
        convertedValue = gbValue.toFixed(2);
        // 去除不必要的小数位
        convertedValue = parseFloat(convertedValue).toString();
      }

      this.setState({
        customMemoryUnit: value,
        customMemoryValue: convertedValue,
        customMemoryError: '' // 清除错误信息
      }, () => {
        // 切换单位后重新验证
        this.validateCustomMemory();
      });
    } else {
      this.setState({
        customMemoryUnit: value,
        customMemoryError: ''
      });
    }
  }
  
  handleCustomCpuChange = (e) => {
    this.setState({
      customCpuValue: e.target.value
    });
  }
  checkNum = (value, type) => {
    const { memoryMarksObj, cpuMarksObj } = this.state
    const { showEnterprisePlugin } = this.props
    let num = 0
    if (type == 'memory') {
      Object.keys(memoryMarksObj).forEach(item => {
        if (item == value) {
          num = memoryMarksObj[item]
        }
      })
      // 如果没有匹配到预设值且不是企业版，则认为是自定义值
      if (num === 0 && value > 0 && !showEnterprisePlugin) {
        num = 10; // 自定义选项的滑块位置
      }
    }
    if (type == 'cpu') {
      Object.keys(cpuMarksObj).forEach(item => {
        if (item == value) {
          num = cpuMarksObj[item]
        }
      })
      // 如果没有匹配到预设值且不是企业版，则认为是自定义值
      if (num === 0 && value > 0 && !showEnterprisePlugin) {
        num = 9; // 自定义选项的滑块位置
      }
    }
    return num
  }
  getFormValues = (data, type) => {
    const { cpuMarksObj, memoryMarksObj, isCustomMemory, isCustomCpu, customMemoryValue, customCpuValue, customMemoryUnit } = this.state
    let num = 0
    if (type == 'memory') {
      if (isCustomMemory && data === 10) {
        if (customMemoryValue && customMemoryValue !== '') {
          // 自定义内存值，根据单位转换为MB
          num = customMemoryUnit === 'GB' ? parseFloat(customMemoryValue) * 1024 : parseFloat(customMemoryValue);
        } else {
          num = 0; // 如果没有输入值，返回0
        }
      } else {
        Object.keys(memoryMarksObj).forEach(item => {
          if (memoryMarksObj[item] == data) {
            num = item
          }
        })
      }
    } else {
      if (isCustomCpu && data === 9) {
        if (customCpuValue && customCpuValue !== '') {
          // 自定义CPU值，转换为m
          num = parseFloat(customCpuValue) * 1000;
        } else {
          num = 0; // 如果没有输入值，返回0
        }
      } else {
        Object.keys(cpuMarksObj).forEach(item => {
          if (cpuMarksObj[item] == data) {
            num = item
          }
        })
      }
    }
    return num
  }
  render() {
    const { appDetail, form, showEnterprisePlugin } = this.props;
    const {
      is_flag,
      setUnit,
      isComponentType,
      isMemory,
      isCpu,
      memoryMarks,
      cpuMarks,
      cpuValue,
      memoryValue,
      memorySliderMax,
      memorySliderMin,
      cpuSliderMax,
      cpuSliderMin,
      isCustomMemory,
      isCustomCpu,
      customMemoryValue,
      customCpuValue,
      customMemoryUnit,
      customMemoryError
    } = this.state
    const { getFieldDecorator } = form;
    const {
      extend_method: extendMethod,
      min_memory,
      min_cpu: minCpu
    } = appDetail.service;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
    const extendMethods = method == 'state_singleton' ? 'state_multiple' : method == 'stateless_singleton' ? 'stateless_multiple' : method == 'job' ? 'job' : method == 'cronjob' ? 'cronjob' : method;
    const list = this.state.memoryList;
    const arrOption = [
      { name: formatMessage({ id: 'componentOverview.body.Strategy.hour' }), value: '0 * * * *' },
      { name: formatMessage({ id: 'componentOverview.body.Strategy.day' }), value: '0 0 * * *' },
      { name: formatMessage({ id: 'componentOverview.body.Strategy.week' }), value: '0 0 * * 0' },
      { name: formatMessage({ id: 'componentOverview.body.Strategy.month' }), value: '0 0 1 * *' },
      { name: formatMessage({ id: 'componentOverview.body.Strategy.year' }), value: '0 0 1 1 *' }
    ]
    const radioStyle = {
      display: 'block',
      height: '30px',
      lineHeight: '30px'
    };
    const formItemLayout = {
      labelCol: {
        xs: {
          span: 24
        },
        sm: {
          span: 3
        }
      },
      wrapperCol: {
        xs: {
          span: 24
        },
        sm: {
          span: 21
        }
      }
    };
    return (
      <Card
        title={formatMessage({ id: 'componentCheck.advanced.setup.basic_info' })}
        style={{
          marginBottom: 16
        }}
      >
        <Row>
          <Col span={18}>
            <Form.Item style={{ marginTop: '6px' }} {...formItemLayout} label={formatMessage({ id: 'componentCheck.advanced.setup.basic_info.label.extend_method' })}>
              {getFieldDecorator('extend', {
                initialValue: method !== 'stateless_multiple' ? true : false,
                rules: [
                  {
                    required: true,
                    message: formatMessage({ id: 'placeholder.setting.extend_method' })
                  }
                ]
              })(
                <RadioGroup onChange={this.RadioChangeComponentType}>
                  <RadioButton key='default' value={false}>
                    {formatMessage({ id: 'componentCheck.advanced.setup.deploy_attr.Stateless_type' })}
                  </RadioButton>
                  <RadioButton key='rest' value={true}>
                    {formatMessage({ id: 'componentCheck.advanced.setup.deploy_attr.Other_types' })}
                  </RadioButton>
                </RadioGroup>
              )}
            </Form.Item>
            {isComponentType && <Form.Item style={{ paddingLeft: '160px' }} {...formItemLayout}>
              {getFieldDecorator('extend_method', {
                initialValue: extendMethods,
                rules: [
                  {
                    required: true,
                    message: formatMessage({ id: 'placeholder.setting.extend_method' })
                  }
                ]
              })(
                <RadioGroup>
                  {globalUtil.getSupportComponentTyps().map(item => {
                    return (
                      <Radio key={item.type} onChange={this.onChecks} style={radioStyle} value={item.type}>
                        {item.desc}
                      </Radio>
                    );
                  })}
                </RadioGroup>
              )}
            </Form.Item>}
            {is_flag && <Form.Item {...formItemLayout}>
              {getFieldDecorator('schedule', {
                initialValue: '0 * * * *',
                rules: [
                  {
                    required: false,
                    message: formatMessage({ id: 'placeholder.setting.schedule' })
                  }
                ]
              })(
                <Row className={styles.selectRow} type="flex" style={{ margin: '14px 0px', marginTop: '-20px' }}>
                  <div style={{ marginLeft: '160px', fontWeight: 'bolder', marginTop: '-4px' }}>
                    {formatMessage({ id: 'componentCheck.advanced.setup.basic_info.label.schedule' })}
                  </div>
                  <AutoComplete
                    defaultValue={'0 * * * *'}
                  >
                    {(arrOption.length > 0)
                      ? arrOption.map((item) => {
                        const res = (
                          <AutoComplete.Option value={item.value}>
                            {item.name}
                          </AutoComplete.Option>
                        );
                        return res;
                      })
                      : null}
                  </AutoComplete>
                </Row>
              )}
            </Form.Item>
            }

            <Form.Item {...formItemLayout} label={formatMessage({ id: 'componentCheck.advanced.setup.basic_info.label.min_memory' })}>
              {getFieldDecorator('min_memory', {
                initialValue: memoryValue,
                rules: [
                  {
                    required: true,
                    message: formatMessage({ id: 'placeholder.setting.min_memory' })
                  }
                ]
              })(
                <Slider
                  style={{ width: '500px' }}
                  marks={memoryMarks}
                  min={memorySliderMin}
                  max={memorySliderMax}
                  step={null}
                  defaultValue={memoryValue}
                  onChange={this.handleMemoryChange}
                  tooltipVisible={false}
                />
              )}
            </Form.Item>
            {!showEnterprisePlugin && isCustomMemory && (
              <Form.Item
                {...formItemLayout}
                label={formatMessage({ id: 'componentOverview.body.Expansion.customMemory' })}
                validateStatus={customMemoryError ? 'error' : ''}
                help={customMemoryError}
              >
                <Input.Group compact>
                  <Input
                    style={{ width: '150px' }}
                    placeholder={customMemoryUnit === 'GB' ? '例如: 1.5' : '例如: 512'}
                    value={customMemoryValue}
                    onChange={this.handleCustomMemoryChange}
                    onBlur={this.validateCustomMemory}
                    type="number"
                    min={customMemoryUnit === 'GB' ? 1 : 1}
                    step={customMemoryUnit === 'GB' ? 0.1 : 1}
                  />
                  <Select
                    value={customMemoryUnit}
                    onChange={this.handleMemoryUnitChange}
                    style={{ width: 80 }}
                  >
                    <Option value="MB">MB</Option>
                    <Option value="GB">GB</Option>
                  </Select>
                </Input.Group>
              </Form.Item>
            )}
            <Form.Item {...formItemLayout} label={formatMessage({ id: 'componentCheck.advanced.setup.basic_info.label.min_cpu' })}>
              {getFieldDecorator('min_cpu', {
                initialValue: cpuValue,
                rules: [
                  {
                    required: true,
                    message: formatMessage({ id: 'placeholder.plugin.min_cpu' })
                  },
                  {
                    pattern: new RegExp(/^[0-9]\d*$/, 'g'),
                    message: formatMessage({ id: 'placeholder.plugin.min_cpuMsg' })
                  }
                ]
              })(
                <Slider
                  style={{ width: '500px' }}
                  marks={cpuMarks}
                  min={cpuSliderMin}
                  max={cpuSliderMax}
                  step={null}
                  defaultValue={cpuValue}
                  onChange={this.handleCpuChange}
                  tooltipVisible={false}
                />
              )}
            </Form.Item>
            {!showEnterprisePlugin && isCustomCpu && (
              <Form.Item {...formItemLayout} label="自定义CPU">
                <Input
                  style={{ width: '200px' }}
                  placeholder="请输入CPU大小"
                  value={customCpuValue}
                  onChange={this.handleCustomCpuChange}
                  addonAfter="Core"
                  type="number"
                  min={0.1}
                  step={0.1}
                />
              </Form.Item>
            )}
          </Col>
          {showEnterprisePlugin && (
            <Col span={6}>
              <PriceCard
                key={cpuValue * memoryValue}
                type='card'
                cpu_use={this.getFormValues(cpuValue, 'cpu')}
                memory_use={this.getFormValues(memoryValue, 'memory')}
              />
            </Col>
          )}
        </Row>
      </Card>
    );
  }
}

// 虚拟机基础信息配置
@connect(null, null, null, { withRef: true })
@Form.create()
class VirtualMachineBaseInfo extends PureComponent {
  constructor(props) {
    super(props)
    const vmResources = normalizeVmServiceResources(props.appDetail && props.appDetail.service)
    this.state = {
      memoryList: [
        {
          text: formatMessage({ id: 'Vm.createVm.2g' }),
          value: 2048
        },
        {
          text: formatMessage({ id: 'Vm.createVm.4g' }),
          value: 1024 * 4
        },
        {
          text: formatMessage({ id: 'Vm.createVm.8g' }),
          value: 1024 * 8
        },
        {
          text: formatMessage({ id: 'Vm.createVm.16g' }),
          value: 1024 * 16
        },
        {
          text: formatMessage({ id: 'Vm.createVm.Custom' }),
          value: "custom"
        }
      ],
      is_flag: false,
      setUnit: (vmResources.minMemory % 1024 === 0) ? 'G' : 'M',
      setUnitDisk: 'G',
      memoryValue: this.handleMinMemory(vmResources.minMemory, vmResources.minCpu),
      volumeOpts: [],
      rootDiskVolumeType: '',
    }
  }

  componentDidMount() {
    const { onRefCpu } = this.props
    if (onRefCpu) {
      this.props.onRefCpu(this)
    }
    this.fetchVolumeOpts();
    this.fetchRootDiskVolume();
  }

  fetchVolumeOpts = () => {
    const { appDetail, dispatch, form } = this.props;
    dispatch({
      type: 'appControl/fetchVolumeOpts',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appDetail.service.service_alias
      },
      callback: data => {
        const volumeOpts = (data && data.list) || [];
        const defaultVolumeType = this.state.rootDiskVolumeType || (volumeOpts[0] && volumeOpts[0].volume_type) || '';
        this.setState({
          volumeOpts,
          rootDiskVolumeType: defaultVolumeType
        });
        if (!form.getFieldValue('disk_volume_type') && defaultVolumeType) {
          form.setFieldsValue({
            disk_volume_type: defaultVolumeType
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  fetchRootDiskVolume = () => {
    const { appDetail, dispatch, form } = this.props;
    dispatch({
      type: 'appControl/fetchVolumes',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: appDetail.service.service_alias,
        is_config: false
      },
      callback: data => {
        const rootVolume = ((data && data.list) || []).find(
          item => item.volume_name === 'disk' || item.disk_role === 'root'
        );
        if (!rootVolume || !rootVolume.volume_type) {
          return;
        }
        this.setState({
          rootDiskVolumeType: rootVolume.volume_type
        });
        form.setFieldsValue({
          disk_volume_type: rootVolume.volume_type
        });
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  handleSubmitCpu = beforeSubmit => {
    const { setUnit, volumeOpts } = this.state
    const { form, onSubmit } = this.props;
    return new Promise(resolve => {
      form.validateFields(async (err, fieldsValue) => {
      if (!err && onSubmit && fieldsValue) {
        if (volumeOpts.length === 0) {
          notification.warning({
            message: formatMessage({ id: 'Vm.createVm.noLiveMigrationStorage' })
          });
          resolve(false);
          return;
        }
        if (fieldsValue.min_memory == 'custom' && fieldsValue.memory_value) {
          if (setUnit) {
            const memoryNum = setUnit == "G" ? fieldsValue.memory_value * 1024 : fieldsValue.memory_value
            fieldsValue.min_memory = memoryNum
          } else {
            const memoryNum = sourceUtil.getUnit(512) == "G" ? Number(fieldsValue.memory_value * 1024) : Number(fieldsValue.memory_value)
            fieldsValue.min_memory = memoryNum
          }
          fieldsValue.min_cpu = Number(fieldsValue.min_cpu)
        } else {
          switch (fieldsValue.min_memory) {
            case 2048:
              fieldsValue.min_memory = 2048
              fieldsValue.min_cpu = 2000
              break;
            case 1024 * 4:
              fieldsValue.min_memory = 1024 * 4
              fieldsValue.min_cpu = 2000
              break;
            case 1024 * 8:
              fieldsValue.min_memory = 1024 * 8
              fieldsValue.min_cpu = 4000
              break;
            case 1024 * 16:
              fieldsValue.min_memory = 1024 * 16
              fieldsValue.min_cpu = 4000
              break;
            default:
              break;
          }
        }
        fieldsValue.disk_cap = fieldsValue.disk_cap * 1
        const selectedVolumeOption = findVolumeOptionByType(volumeOpts, fieldsValue.disk_volume_type);
        fieldsValue.disk_access_mode = resolveVMStorageAccessMode(selectedVolumeOption);
        if (beforeSubmit && beforeSubmit(fieldsValue) === false) {
          resolve(false);
          return;
        }
        try {
          const result = await onSubmit(fieldsValue);
          resolve(result !== false);
        } catch (error) {
          resolve(false);
        }
      } else {
        resolve(false);
      }
      });
    });
  };

  handleAfterChange = (val) => {
    this.setState({
      setUnit: val
    })
  }

  handleMemoryChange = (value) => {
    this.setState({
      memoryValue: value.target.value
    })
  }
  handleMinMemory = (val, cpuValue = normalizeVmServiceResources(this.props.appDetail && this.props.appDetail.service).minCpu) => {
    if (val !== 2048 && val !== 1024 * 4 && val !== 1024 * 8 && val !== 1024 * 16) {
      return "custom"
    } else {
      if (val === 2048 && cpuValue === 2000) {
        return 2048
      } else if (val === 1024 * 4 && cpuValue === 2000) {
        return 1024 * 4
      } else if (val === 1024 * 8 && cpuValue === 4000) {
        return 1024 * 8
      } else if (val === 1024 * 16 && cpuValue === 4000) {
        return 1024 * 16
      }
    }
    return false
  }

  render() {
    const { appDetail, form } = this.props;
    const { getFieldDecorator } = form;
    const {
      extend_method: extendMethod,
    } = appDetail.service;
    const {
      minMemory,
      minCpu,
      diskCap
    } = normalizeVmServiceResources(appDetail.service);
    const { setUnit, memoryValue, volumeOpts } = this.state
    const formItemLayout = {
      labelCol: {
        xs: {
          span: 24
        },
        sm: {
          span: 3
        }
      },
      wrapperCol: {
        xs: {
          span: 24
        },
        sm: {
          span: 21
        }
      }
    };
    const list = this.state.memoryList;
    return (
      <Card
        title={formatMessage({ id: 'componentCheck.advanced.setup.basic_info' })}
        style={{
          marginBottom: 16
        }}
      >
        <Form.Item
          {...formItemLayout}
          label={formatMessage({ id: 'Vm.createVm.specification' })}
          extra={memoryValue == "custom" && formatMessage({ id: 'Vm.createVm.distribution' })}
        >
          {getFieldDecorator('min_memory', {
            initialValue: memoryValue || 0,
            rules: [
              {
                required: true,
              }
            ]
          })(
            <RadioGroup style={{ position: 'relative' }} onChange={this.handleMemoryChange}>
              {list.map((item, index) => {
                return (
                  <RadioButton key={index} value={item.value}>
                    {item.text}
                  </RadioButton>
                );
              })}

            </RadioGroup>
          )}
        </Form.Item>
        {memoryValue == "custom" &&
          <Form.Item {...formItemLayout} label='CPU'>
            {getFieldDecorator('min_cpu', {
              initialValue: minCpu || 0,
              rules: [
                {
                  required: true,
                  message: formatMessage({ id: 'placeholder.plugin.min_cpu' })
                }
              ]
            })(
              <Input
                style={{ width: '200px' }}
                type='number'
                addonAfter="m"
              />
            )}
          </Form.Item>
        }
        {memoryValue == "custom" &&
          <Form.Item
            {...formItemLayout}
            label={formatMessage({ id: 'Vm.createVm.memory' })}
          >
            {getFieldDecorator('memory_value', {
              initialValue: (`${minMemory % 1024 === 0 ? minMemory / 1024 : minMemory}` * 1) || 0,
              rules: [
                {
                  required: true,
                  message: formatMessage({ id: 'placeholder.setting.min_memory' })
                }
              ]
            })(
              <Input
                style={{ width: '160px', margin: '4px 0px 0px 4px' }}
                addonAfter={
                  <Select value={setUnit ? setUnit : sourceUtil.getUnit(minMemory)} onChange={this.handleAfterChange}>
                    <Option value="M">M</Option>
                    <Option value="G">G</Option>
                  </Select>
                }
              />)}
          </Form.Item>
        }
        <Form.Item {...formItemLayout} label={formatMessage({ id: 'Vm.createVm.disk' })}>
          {getFieldDecorator('disk_cap', {
            initialValue: diskCap || 0,
            rules: [
              {
                required: true,
                message: formatMessage({ id: 'placeholder.setting.min_memory' })
              }
            ]
          })(
            <Input
              style={{ width: '200px' }}
              type="number"
              min={1}
              addonAfter="GB"
            />
          )}
        </Form.Item>
        <Form.Item
          {...formItemLayout}
          label={formatMessage({ id: 'componentCheck.advanced.setup.storage_setting.label.volume_type' })}
          extra={volumeOpts.length === 0 ? formatMessage({ id: 'Vm.createVm.noLiveMigrationStorageHint' }) : null}
        >
          {getFieldDecorator('disk_volume_type', {
            initialValue: this.state.rootDiskVolumeType || (volumeOpts[0] && volumeOpts[0].volume_type) || '',
            rules: [
              {
                required: true,
                message: formatMessage({ id: 'Vm.createVm.selectLiveMigrationStorage' })
              }
            ]
          })(
            <Select
              style={{ width: '200px' }}
              disabled={volumeOpts.length === 0}
              placeholder={formatMessage({ id: 'Vm.createVm.selectLiveMigrationStorage' })}
            >
              {volumeOpts.map(item => (
                <Option key={item.volume_type} value={item.volume_type}>
                  {item.name_show || item.volume_type}
                </Option>
              ))}
            </Select>
          )}
        </Form.Item>
        {volumeOpts.length === 0 ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message={formatMessage({ id: 'Vm.createVm.noLiveMigrationStorage' })}
          />
        ) : null}
      </Card>
    )
  }
}

// eslint-disable-next-line react/no-multi-comp
@connect(null, null, null, { withRef: true })
class RenderDeploy extends PureComponent {
  constructor(arg) {
    super(arg);
    this.state = {
      runtimeInfo: '',
    };
  }
  componentDidMount() {
    if (appUtil.isManualImage(this.props.appDetail)) {
      this.setState({ runtimeInfo: {} });
    } else {
      this.getRuntimeInfo();
    }
    this.props.onRef(this)
  }
  componentWillUnmount() {
    if (this.props.onReadyChange) {
      this.props.onReadyChange(false)
    }
  }
  notifyReady = () => {
    const { appDetail, onReadyChange } = this.props;
    if (!onReadyChange) {
      return;
    }
    const language = !appUtil.isManualImage(appDetail) && appUtil.getLanguage(appDetail);
    const cpuReady = Boolean(
      this.childCpu && typeof this.childCpu.handleSubmitCpu === 'function'
    );
    const runtimeReady = !language || Boolean(
      this.child && typeof this.child.handleSubmit === 'function'
    );
    onReadyChange(cpuReady && runtimeReady);
  }
  onRef = (ref) => {
    this.child = ref
    this.notifyReady()
  }
  onRefCpu = (ref) => {
    this.childCpu = ref
    this.notifyReady()
  }
  childFn = async beforeSubmit => {
    const {
      appDetail,
    } = this.props;
    const isDeploytype = true;
    const isSource = true;
    const { runtimeInfo } = this.state
    const language = !appUtil.isManualImage(appDetail) && appUtil.getLanguage(appDetail);

    if (!this.childCpu || typeof this.childCpu.handleSubmitCpu !== 'function') {
      return false
    }

    // 先执行 CPU 内存验证，如果验证失败则返回 false
    const cpuResult = await this.childCpu.handleSubmitCpu(beforeSubmit)
    if (cpuResult === false) {
      return false
    }

    // 如果有语言运行时配置，等待保存完成后再跳转
    if (language && runtimeInfo && isSource) {
      if (!this.child || typeof this.child.handleSubmit !== 'function') {
        return false
      }
      const runtimeResult = await this.child.handleSubmit()
      if (runtimeResult === false) {
        return false
      }
    }

    return true
  }
  getRuntimeInfo = () => {
    this.props.dispatch({
      type: 'appControl/getRuntimeBuildInfo',
      payload: {
        team_name: globalUtil.getCurrTeamName(),
        app_alias: this.props.appDetail.service.service_alias
      },
      callback: data => {
        if (data) {
          const runtimeInfo = data.bean ? data.bean : {};
          this.setState({
            runtimeInfo: mergeCreateRuntimeInfo(runtimeInfo, readSourceBuildConfig())
          });
        }
      },
      handleError: err => {
        handleAPIError(err);
      }
    });
  };

  render() {
    const {
      appDetail,
      handleBuildSwitch,
      handleEditInfo,
      handleEditRuntime,
      showEnterprisePlugin
    } = this.props;
    const isDeploytype = true;
    const isSource = true;
    const { runtimeInfo } = this.state;
    const method = appDetail && appDetail.service && appDetail.service.extend_method
    if (!runtimeInfo) return null;
    const language = !appUtil.isManualImage(appDetail) && appUtil.getLanguage(appDetail);
    return (
      <div>
        {isDeploytype && (
          <>
            {method == 'vm' ? (
              <VirtualMachineBaseInfo onRefCpu={this.onRefCpu} onSubmit={handleEditInfo} handleBuildSwitch={handleBuildSwitch} appDetail={appDetail} showEnterprisePlugin={showEnterprisePlugin} />
            ) : (
              <BaseInfo onRefCpu={this.onRefCpu} appDetail={appDetail} onSubmit={handleEditInfo} handleBuildSwitch={handleBuildSwitch} showEnterprisePlugin={showEnterprisePlugin} />
            )}
          </>
        )}
        {language && runtimeInfo && isSource && (
          <CodeBuildConfig
            appDetail={this.props.appDetail}
            onSubmit={handleEditRuntime}
            isBtn={false}
            isCreate
            language={language}
            runtimeInfo={this.state.runtimeInfo}
            onRef={this.onRef}
          />
        )}
      </div>
    );
  }
}
// eslint-disable-next-line react/no-multi-comp
@connect(
  ({ teamControl }) => ({
    currentTeamPermissionsInfo: teamControl.currentTeamPermissionsInfo
  }),
  null,
  null,
  {
    withRef: true
  }
)
export default class Index extends PureComponent {
  constructor(props) {
    super(props);
    this.state = {};
  }
  componentDidMount() {
    //通过pros接收父组件传来的方法
    this.props.onRef(this)
  }
  onRef = (ref) => {
    this.child = ref
  }
  childFn = async beforeSubmit => {
    // 调用子组件的方法并等待验证和保存完成
    if (!this.child || typeof this.child.childFn !== 'function') {
      return false
    }
    const result = await this.child.childFn(beforeSubmit)
    return result
  }
  handlePermissions = type => {
    const { currentTeamPermissionsInfo } = this.props;
    return roleUtil.querySpecifiedPermissionsInfo(
      currentTeamPermissionsInfo,
      type
    );
  };

  render() {
    const { appDetail, handleBuildSwitch, handleEditInfo, handleEditRuntime, showEnterprisePlugin } = this.props;
    return (
      <div>
        <div
          style={{
            overflow: 'hidden'
          }}
        >
          <div
            className={styles.content}
            style={{
              overflow: 'hidden',
              marginBottom: 40
            }}
          >
            <RenderDeploy
              updateDetail={this.props.updateDetail}
              handleEditInfo={handleEditInfo}
              appDetail={appDetail}
              handleBuildSwitch={handleBuildSwitch}
              handleEditRuntime={handleEditRuntime}
              showEnterprisePlugin={showEnterprisePlugin}
              onRef={this.onRef}
              onReadyChange={this.props.onReadyChange}
            />
          </div>
        </div>
      </div>
    );
  }
}
