import aiTech from "./ai-tech.jpg";
import creator from "./creator.jpg";
import video from "./video.jpg";
import gadget from "./gadget.jpg";
import food from "./food.jpg";
import travel from "./travel.jpg";
import lifestyle from "./lifestyle.jpg";
import fitness from "./fitness.jpg";
import finance from "./finance.jpg";
import story from "./story.jpg";

/** 本地兜底封面图（网络下载，用于远程封面失败/缺失时的视觉降级）。 */
export const LOCAL_COVERS: readonly string[] = [aiTech, creator, video, gadget, food, travel, lifestyle, fitness, finance, story];

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

export function coverFor(seed: string, platform?: string): string {
  const text = `${platform ?? ""} ${seed}`.toLowerCase();
  let index = hash(seed || platform || "cover") % LOCAL_COVERS.length;
  if (/food|美食|吃|coffee|咖啡|cook/.test(text)) index = 4;
  else if (/travel|旅游|城市|街|city|dest/.test(text)) index = 5;
  else if (/fitness|健身|运动|sport/.test(text)) index = 7;
  else if (/finance|理财|钱|money|finance|business/.test(text)) index = 8;
  else if (/gadget|phone|tech|digital|电子|数码/.test(text)) index = 3;
  else if (/story|drama|短剧|剧情|film|cinema/.test(text)) index = 9;
  else if (/video|视频|shoot|camera/.test(text)) index = 2;
  else if (/life|生活|日常|vlog/.test(text)) index = 6;
  else if (/ai|人工智能|科技/.test(text)) index = 0;
  else if (/creator|博主|自媒体/.test(text)) index = 1;
  return LOCAL_COVERS[index] ?? aiTech;
}
