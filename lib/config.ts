/**
 * 底层设定：一处改，全站生效。
 * 这些值不放在数据库里，是因为它们描述的是「产品规则」，不是「用户偏好」。
 */
export const DAILY_PLAN_SOFT_LIMIT_MIN = 8 * 60; // 当天计划超过 8 小时给温和提醒
export const BLOCK_MIN_MINUTES = 10;
export const BLOCK_MAX_MINUTES = 12 * 60;

export const KIND_LABEL: Record<string, string> = {
  task: "任务",
  meet: "会议",
  break: "休息",
};
