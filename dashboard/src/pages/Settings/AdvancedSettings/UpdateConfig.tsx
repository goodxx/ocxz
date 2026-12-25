import { Card, Tag } from "antd";
import { PRODUCT_VERSION } from "../../../product";

export default function UpdateConfig() {
  return (
    <Card title="版本信息" style={{ maxWidth: 720 }}>
      <h2>小筑 v{PRODUCT_VERSION} <Tag color="green">内部测试版</Tag></h2>
      <p>当前版本暂未开放在线更新。</p>
    </Card>
  );
}
