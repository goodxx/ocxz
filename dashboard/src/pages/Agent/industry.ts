export function offTopic(...values: unknown[]) {
  return /专家工作台|expert-workbench-app|育儿|育婴|亲子|母婴|带娃|宝宝成长|儿童陪伴|家庭教育|parenting|childcare|baby-care|bilibili-anime|meituan-living|stock-assistant|demo-greeting|demo-ui-card/i.test(
    values
      .filter((v) => v != null)
      .map((v) => (typeof v === "string" ? v : JSON.stringify(v)))
      .join(" "),
  );
}
export function priority(...values: unknown[]) {
  return /律师|法律|法务|合同|案例|证据|诉讼|律所|档案|脱敏|普法|运营|新媒体|抖音|小红书|公众号|短视频|视频号|文案|lawyer|legal|contract|douyin|xiaohongshu|wechat|marketing|social-media/i.test(
    values.join(" "),
  )
    ? 0
    : 1;
}
