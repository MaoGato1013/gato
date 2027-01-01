export const WORKSPACE_KEY = 'gato-workspace';
export const MAKEUP_STYLES = ['日常妆', 'COS 妆', '活动妆', '新娘妆', '古风妆', '舞台妆', '跟妆', '其它'];
export const MAKEUP_COLORS = ['其他', '暖色系', '冷色系', '中性色', '撞色', '低饱和', '高饱和'];

export function storedWorkspace() {
  try {
    return localStorage.getItem(WORKSPACE_KEY) === 'makeup' ? 'makeup' : 'photo';
  } catch {
    return 'photo';
  }
}
