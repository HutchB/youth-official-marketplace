/**
 * 功能开关的显示名。
 *
 * 画布后端的开关名是随版本长的（`teamsEnabled`、`ecommerceEnabled`…），插件的语言表
 * 不可能每出现一个就跟一次。缺键时上一版直接把 `features.name.teamsEnabled` 这串原文
 * 摆到界面上；这里改成「键缺失就按名字本身读」——去掉 Enabled/Visible 后缀、驼峰拆词、
 * 首字母大写，至少是一句能看懂的英文，而不是一条漏翻的键。
 */
export function humanizeFeatureKey(key: string): string {
    const stripped = key
        .replace(/Enabled$/, "")
        .replace(/VisibleToUsers$/, "")
        .replace(/Visible$/, "");
    const words = (stripped || key)
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .trim()
        .toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

type Translate = (key: string) => string;

/** 先查语言表，缺键回落到 humanize。 */
export function featureLabel(t: Translate, key: string): string {
    const id = `features.name.${key}`;
    const label = t(id);
    return label && label !== id ? label : humanizeFeatureKey(key);
}
