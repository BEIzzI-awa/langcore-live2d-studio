import type { PackLocale } from '../characters/types';
import type { AccessoryAnchor } from './accessoryProtocol';

export interface AccessoryCopy {
  button: string;
  title: string;
  close: string;
  cancel: string;
  tabLibrary: string;
  tabWorn: string;
  tabUpload: string;
  anchors: Record<AccessoryAnchor, string>;
  loading: string;
  /** Label of the button that pulls the latest list from the cloud. */
  refresh: string;
  syncedAt: string;
  like: string;
  unlike: string;
  loadMore: string;
  empty: string;
  unavailable: string;
  unavailableHint: string;
  networkError: string;
  wear: string;
  takeOff: string;
  takeOffAll: string;
  mineBadge: string;
  localBadge: string;
  report: string;
  reportConfirm: string;
  reported: string;
  reportedHidden: string;
  remove: string;
  removeConfirm: string;
  removed: string;
  wornEmpty: string;
  wornFull: string;
  posX: string;
  posY: string;
  size: string;
  pickImage: string;
  pickAnother: string;
  pickHint: string;
  nameLabel: string;
  namePlaceholder: string;
  anchorLabel: string;
  tryOnHint: string;
  consent: string;
  upload: string;
  uploading: string;
  uploaded: string;
  publishDraft: string;
  expired: string;
  errors: Record<string, string>;
  errorFallback: string;
  paletteKeywords: string;
}

export const ACCESSORY_COPY: Record<PackLocale, AccessoryCopy> = {
  'zh-CN': {
    button: '配饰库',
    title: '云端配饰库',
    close: '关闭',
    cancel: '取消',
    tabLibrary: '素材库',
    tabWorn: '已戴',
    tabUpload: '上传',
    anchors: { head: '头上', body: '身上', float: '悬浮' },
    loading: '加载中…',
    refresh: '同步',
    syncedAt: '{time} 已同步',
    like: '点赞',
    unlike: '取消点赞',
    loadMore: '加载更多',
    empty: '素材库还是空的，来上传第一个配饰吧。',
    unavailable: '这个站点还没有开通云端配饰库',
    unavailableHint: '仍然可以在「上传」里选一张图，先在本地给角色试戴。',
    networkError: '网络好像断了，稍后再试。',
    wear: '戴上',
    takeOff: '取下',
    takeOffAll: '全部取下',
    mineBadge: '我的',
    localBadge: '仅本地',
    report: '举报',
    reportConfirm: '确定举报「{name}」吗？多人举报后它会从素材库里隐藏。',
    reported: '已举报，谢谢',
    reportedHidden: '已举报，这个配饰已被隐藏',
    remove: '从云端删除',
    removeConfirm: '确定把「{name}」从云端素材库删除吗？删除后无法恢复。',
    removed: '已从云端删除',
    wornEmpty: '还没有戴任何配饰。到「素材库」里点一个，或者在「上传」里试戴自己的图。',
    wornFull: '最多同时戴 {n} 个配饰，先取下一个再戴',
    posX: '左右',
    posY: '上下',
    size: '大小',
    pickImage: '选择图片',
    pickAnother: '换一张',
    pickHint: '建议用透明底 PNG。图片会在本地自动裁边、缩小到 512 像素以内，并去掉拍摄信息。',
    nameLabel: '名字',
    namePlaceholder: '例如：小熊发夹',
    anchorLabel: '戴在哪里',
    tryOnHint: '已经戴到角色身上了，拖动下面的滑块调整位置和大小。',
    consent: '我确认这张图是我自己画的，或者我有权公开分享；上传后所有人都能看到并使用它。',
    upload: '上传到云端',
    uploading: '上传中…',
    uploaded: '上传成功，已放进素材库',
    publishDraft: '去上传',
    expired: '有配饰已经失效，已自动取下',
    errors: {
      bad_image: '这张图用不了，请换一张 PNG / JPG / WebP',
      image_too_large: '图片太大了，请换一张更简单的图',
      bad_name: '名字需要 1–24 个字',
      consent_required: '请先勾选确认',
      rate_limited: '今天操作太多次了，明天再来吧',
      library_full: '素材库已经满了，暂时无法上传',
      not_found: '这个配饰已经不在了',
      forbidden: '只能删除自己上传的配饰',
      unavailable: '这个站点还没有开通云端配饰库',
      network: '网络好像断了，稍后再试',
    },
    errorFallback: '操作失败，请稍后再试',
    paletteKeywords: 'accessory library cloud upload wear 配饰 饰品 素材库 云端 上传 试戴 帽子 徽章 挂件',
  },
  'zh-TW': {
    button: '配飾庫',
    title: '雲端配飾庫',
    close: '關閉',
    cancel: '取消',
    tabLibrary: '素材庫',
    tabWorn: '已戴',
    tabUpload: '上傳',
    anchors: { head: '頭上', body: '身上', float: '懸浮' },
    loading: '載入中…',
    refresh: '同步',
    syncedAt: '{time} 已同步',
    like: '按讚',
    unlike: '取消按讚',
    loadMore: '載入更多',
    empty: '素材庫還是空的，來上傳第一個配飾吧。',
    unavailable: '這個站點還沒有開通雲端配飾庫',
    unavailableHint: '仍然可以在「上傳」裡選一張圖，先在本機給角色試戴。',
    networkError: '網路好像斷了，稍後再試。',
    wear: '戴上',
    takeOff: '取下',
    takeOffAll: '全部取下',
    mineBadge: '我的',
    localBadge: '僅本機',
    report: '檢舉',
    reportConfirm: '確定檢舉「{name}」嗎？多人檢舉後它會從素材庫裡隱藏。',
    reported: '已檢舉，謝謝',
    reportedHidden: '已檢舉，這個配飾已被隱藏',
    remove: '從雲端刪除',
    removeConfirm: '確定把「{name}」從雲端素材庫刪除嗎？刪除後無法復原。',
    removed: '已從雲端刪除',
    wornEmpty: '還沒有戴任何配飾。到「素材庫」裡點一個，或者在「上傳」裡試戴自己的圖。',
    wornFull: '最多同時戴 {n} 個配飾，先取下一個再戴',
    posX: '左右',
    posY: '上下',
    size: '大小',
    pickImage: '選擇圖片',
    pickAnother: '換一張',
    pickHint: '建議用透明底 PNG。圖片會在本機自動裁邊、縮小到 512 像素以內，並去掉拍攝資訊。',
    nameLabel: '名字',
    namePlaceholder: '例如：小熊髮夾',
    anchorLabel: '戴在哪裡',
    tryOnHint: '已經戴到角色身上了，拖動下面的滑桿調整位置和大小。',
    consent: '我確認這張圖是我自己畫的，或者我有權公開分享；上傳後所有人都能看到並使用它。',
    upload: '上傳到雲端',
    uploading: '上傳中…',
    uploaded: '上傳成功，已放進素材庫',
    publishDraft: '去上傳',
    expired: '有配飾已經失效，已自動取下',
    errors: {
      bad_image: '這張圖用不了，請換一張 PNG / JPG / WebP',
      image_too_large: '圖片太大了，請換一張更簡單的圖',
      bad_name: '名字需要 1–24 個字',
      consent_required: '請先勾選確認',
      rate_limited: '今天操作太多次了，明天再來吧',
      library_full: '素材庫已經滿了，暫時無法上傳',
      not_found: '這個配飾已經不在了',
      forbidden: '只能刪除自己上傳的配飾',
      unavailable: '這個站點還沒有開通雲端配飾庫',
      network: '網路好像斷了，稍後再試',
    },
    errorFallback: '操作失敗，請稍後再試',
    paletteKeywords: 'accessory library cloud upload wear 配飾 飾品 素材庫 雲端 上傳 試戴 帽子 徽章 掛件',
  },
  en: {
    button: 'Accessories',
    title: 'Cloud accessory library',
    close: 'Close',
    cancel: 'Cancel',
    tabLibrary: 'Library',
    tabWorn: 'Wearing',
    tabUpload: 'Upload',
    anchors: { head: 'Head', body: 'Body', float: 'Floating' },
    loading: 'Loading…',
    refresh: 'Sync',
    syncedAt: 'Synced {time}',
    like: 'Like',
    unlike: 'Unlike',
    loadMore: 'Load more',
    empty: 'The library is empty — upload the first accessory.',
    unavailable: 'This site has not enabled the cloud accessory library',
    unavailableHint: 'You can still pick a picture under “Upload” and try it on locally.',
    networkError: 'Network error. Please try again later.',
    wear: 'Wear',
    takeOff: 'Take off',
    takeOffAll: 'Take off all',
    mineBadge: 'Mine',
    localBadge: 'Local only',
    report: 'Report',
    reportConfirm: 'Report “{name}”? It is hidden from the library once several people report it.',
    reported: 'Reported — thank you',
    reportedHidden: 'Reported — this accessory is now hidden',
    remove: 'Delete from cloud',
    removeConfirm: 'Delete “{name}” from the cloud library? This cannot be undone.',
    removed: 'Deleted from the cloud',
    wornEmpty: 'Nothing on yet. Pick one in “Library”, or try your own picture under “Upload”.',
    wornFull: 'Up to {n} accessories at once — take one off first',
    posX: 'Left / right',
    posY: 'Up / down',
    size: 'Size',
    pickImage: 'Choose picture',
    pickAnother: 'Choose another',
    pickHint:
      'A transparent PNG works best. The picture is trimmed, shrunk to 512 px and stripped of camera metadata on your device.',
    nameLabel: 'Name',
    namePlaceholder: 'e.g. Bear hair clip',
    anchorLabel: 'Where to wear it',
    tryOnHint: 'It is on the character now — drag the sliders to adjust position and size.',
    consent:
      'I made this picture myself or have the right to share it publicly; once uploaded, everyone can see and use it.',
    upload: 'Upload to cloud',
    uploading: 'Uploading…',
    uploaded: 'Uploaded to the library',
    publishDraft: 'Upload',
    expired: 'Some accessories are no longer available and were taken off',
    errors: {
      bad_image: 'This picture cannot be used — try a PNG, JPG or WebP',
      image_too_large: 'The picture is too large — try a simpler one',
      bad_name: 'The name needs 1–24 characters',
      consent_required: 'Please tick the confirmation first',
      rate_limited: 'Too many requests today — come back tomorrow',
      library_full: 'The library is full for now',
      not_found: 'This accessory no longer exists',
      forbidden: 'You can only delete your own uploads',
      unavailable: 'This site has not enabled the cloud accessory library',
      network: 'Network error. Please try again later',
    },
    errorFallback: 'Something went wrong. Please try again later',
    paletteKeywords: 'accessory accessories library cloud upload wear hat badge charm community',
  },
  ja: {
    button: 'アクセサリー',
    title: 'クラウドアクセサリーライブラリ',
    close: '閉じる',
    cancel: 'キャンセル',
    tabLibrary: 'ライブラリ',
    tabWorn: '着用中',
    tabUpload: 'アップロード',
    anchors: { head: '頭', body: '体', float: '浮遊' },
    loading: '読み込み中…',
    refresh: '同期',
    syncedAt: '{time} に同期',
    like: 'いいね',
    unlike: 'いいねを取り消す',
    loadMore: 'もっと見る',
    empty: 'ライブラリはまだ空です。最初のアクセサリーをアップロードしましょう。',
    unavailable: 'このサイトではクラウドアクセサリーライブラリが有効になっていません',
    unavailableHint: '「アップロード」で画像を選べば、ローカルで試着できます。',
    networkError: 'ネットワークエラーです。あとでもう一度お試しください。',
    wear: '着ける',
    takeOff: '外す',
    takeOffAll: 'すべて外す',
    mineBadge: '自分の',
    localBadge: 'ローカルのみ',
    report: '報告',
    reportConfirm: '「{name}」を報告しますか？複数人が報告するとライブラリから非表示になります。',
    reported: '報告しました。ありがとうございます',
    reportedHidden: '報告しました。このアクセサリーは非表示になりました',
    remove: 'クラウドから削除',
    removeConfirm: '「{name}」をクラウドライブラリから削除しますか？元に戻せません。',
    removed: 'クラウドから削除しました',
    wornEmpty: 'まだ何も着けていません。「ライブラリ」から選ぶか、「アップロード」で自分の画像を試着できます。',
    wornFull: '同時に着けられるのは {n} 個までです。先に 1 つ外してください',
    posX: '左右',
    posY: '上下',
    size: 'サイズ',
    pickImage: '画像を選ぶ',
    pickAnother: '別の画像にする',
    pickHint:
      '透過 PNG がおすすめです。画像は端末上で余白を切り取り、512 px 以内に縮小し、撮影情報を削除します。',
    nameLabel: '名前',
    namePlaceholder: '例：くまのヘアピン',
    anchorLabel: '着ける場所',
    tryOnHint: 'キャラクターに着けました。下のスライダーで位置とサイズを調整できます。',
    consent:
      'この画像は自分で描いたもの、または公開共有する権利があるものです。アップロード後は誰でも閲覧・使用できます。',
    upload: 'クラウドにアップロード',
    uploading: 'アップロード中…',
    uploaded: 'ライブラリにアップロードしました',
    publishDraft: 'アップロードへ',
    expired: '利用できなくなったアクセサリーを外しました',
    errors: {
      bad_image: 'この画像は使えません。PNG / JPG / WebP をお試しください',
      image_too_large: '画像が大きすぎます。もっとシンプルな画像をお試しください',
      bad_name: '名前は 1〜24 文字で入力してください',
      consent_required: '先に確認にチェックを入れてください',
      rate_limited: '本日の操作回数が上限に達しました。明日またお試しください',
      library_full: 'ライブラリがいっぱいのため、現在アップロードできません',
      not_found: 'このアクセサリーはもう存在しません',
      forbidden: '削除できるのは自分がアップロードしたものだけです',
      unavailable: 'このサイトではクラウドアクセサリーライブラリが有効になっていません',
      network: 'ネットワークエラーです。あとでもう一度お試しください',
    },
    errorFallback: '操作に失敗しました。あとでもう一度お試しください',
    paletteKeywords: 'accessory library cloud upload wear アクセサリー ライブラリ クラウド アップロード 試着 帽子 バッジ',
  },
  ko: {
    button: '액세서리',
    title: '클라우드 액세서리 라이브러리',
    close: '닫기',
    cancel: '취소',
    tabLibrary: '라이브러리',
    tabWorn: '착용 중',
    tabUpload: '업로드',
    anchors: { head: '머리', body: '몸', float: '떠다님' },
    loading: '불러오는 중…',
    refresh: '동기화',
    syncedAt: '{time} 동기화됨',
    like: '좋아요',
    unlike: '좋아요 취소',
    loadMore: '더 보기',
    empty: '라이브러리가 아직 비어 있어요. 첫 액세서리를 업로드해 보세요.',
    unavailable: '이 사이트는 클라우드 액세서리 라이브러리를 아직 켜지 않았습니다',
    unavailableHint: '「업로드」에서 그림을 골라 로컬에서 먼저 착용해 볼 수 있습니다.',
    networkError: '네트워크 오류입니다. 잠시 후 다시 시도해 주세요.',
    wear: '착용',
    takeOff: '벗기',
    takeOffAll: '모두 벗기',
    mineBadge: '내 것',
    localBadge: '로컬 전용',
    report: '신고',
    reportConfirm: '「{name}」을(를) 신고할까요? 여러 명이 신고하면 라이브러리에서 숨겨집니다.',
    reported: '신고했습니다. 감사합니다',
    reportedHidden: '신고했습니다. 이 액세서리는 숨겨졌습니다',
    remove: '클라우드에서 삭제',
    removeConfirm: '「{name}」을(를) 클라우드 라이브러리에서 삭제할까요? 되돌릴 수 없습니다.',
    removed: '클라우드에서 삭제했습니다',
    wornEmpty: '아직 착용한 액세서리가 없습니다. 「라이브러리」에서 고르거나 「업로드」에서 내 그림을 착용해 보세요.',
    wornFull: '한 번에 {n}개까지 착용할 수 있습니다. 먼저 하나를 벗어 주세요',
    posX: '좌우',
    posY: '상하',
    size: '크기',
    pickImage: '그림 선택',
    pickAnother: '다른 그림 선택',
    pickHint:
      '투명 배경 PNG를 권장합니다. 그림은 기기에서 여백을 자르고 512px 이내로 줄이며 촬영 정보를 제거합니다.',
    nameLabel: '이름',
    namePlaceholder: '예: 곰돌이 머리핀',
    anchorLabel: '착용 위치',
    tryOnHint: '캐릭터에 착용했습니다. 아래 슬라이더로 위치와 크기를 조정하세요.',
    consent:
      '이 그림은 제가 직접 그렸거나 공개 공유할 권리가 있습니다. 업로드하면 누구나 보고 사용할 수 있습니다.',
    upload: '클라우드에 업로드',
    uploading: '업로드 중…',
    uploaded: '라이브러리에 업로드했습니다',
    publishDraft: '업로드하러 가기',
    expired: '더 이상 사용할 수 없는 액세서리를 벗겼습니다',
    errors: {
      bad_image: '이 그림은 사용할 수 없습니다. PNG / JPG / WebP로 시도해 주세요',
      image_too_large: '그림이 너무 큽니다. 더 단순한 그림으로 시도해 주세요',
      bad_name: '이름은 1~24자로 입력해 주세요',
      consent_required: '먼저 확인란에 체크해 주세요',
      rate_limited: '오늘 요청이 너무 많습니다. 내일 다시 시도해 주세요',
      library_full: '라이브러리가 가득 차서 지금은 업로드할 수 없습니다',
      not_found: '이 액세서리는 더 이상 존재하지 않습니다',
      forbidden: '직접 업로드한 액세서리만 삭제할 수 있습니다',
      unavailable: '이 사이트는 클라우드 액세서리 라이브러리를 아직 켜지 않았습니다',
      network: '네트워크 오류입니다. 잠시 후 다시 시도해 주세요',
    },
    errorFallback: '작업에 실패했습니다. 잠시 후 다시 시도해 주세요',
    paletteKeywords: 'accessory library cloud upload wear 액세서리 라이브러리 클라우드 업로드 착용 모자 배지',
  },
};

export function accessoryErrorMessage(copy: AccessoryCopy, code: string): string {
  return copy.errors[code] ?? copy.errorFallback;
}
