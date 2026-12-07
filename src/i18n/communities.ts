import type { Locale } from "./locales";
type CommunityText = {
  title: string; name: string; description: string; visibility: string; public: string; private: string;
  create: string; created: string; hint: string; empty: string; open: string; join: string; request: string;
  pending: string; joined: string; leave: string; cancel: string; owner: string; members: string; approve: string;
  remove: string; reject: string; userId: string; failed: string; unavailable: string; profileRequired: string; profile: string;
  busy: string; changed: string; next: string; back: string; space: string; noMembers: string; loading: string; rate: string; limits: string;
} & RebuiltCommunityText;
/** Text for the rebuilt Communities, create and community pages (Stage 2 part (b)). */
type RebuiltCommunityText = {
  intro: string; searchLabel: string; searchSubmit: string; yours: string; yoursEmpty: string; yoursFailed: string; showAllYours: string;
  discover: string; discoverEmpty: string; discoverEmptyHint: string; needName: string; addName: string;
  createTitle: string; createIntro: string; nameHint: string; descriptionHint: string; publicHint: string; privateHint: string;
  cancelCreate: string; invalidName: string; invalidDescription: string; sectionsLabel: string; postsTab: string; membersTab: string;
  requests: string; noRequests: string; membersList: string; noMemberRows: string; noDisplayName: string; searchIn: string;
  joinToPost: string; noPosts: string; morePosts: string; nextRequests: string; nextMembers: string; firstPage: string;
  joinedDone: string; requestedDone: string; leftDone: string; cancelledDone: string; approvedDone: string; rejectedDone: string; removedDone: string;
  loadingPage: string;
  /** Page-load failures (a read failed; nothing the user did). */
  listFailed: string; communityFailed: string; loadFailedBody: string;
  /** A retried create whose earlier request was saved with other details (409). */
  createConflict: string;
};
export const communityText: Record<Locale, CommunityText> = {
  en: {
    title: "Communities", name: "Community name", description: "Description", visibility: "Visibility",
    public: "Public", private: "Private", create: "Create community", created: "Community created.",
    hint: "All verified platform users can discover the name and description, including for private communities. Public spaces are readable by verified users. Private spaces require approved membership.",
    empty: "No communities yet.", open: "Open community", join: "Join community", request: "Request to join",
    pending: "Request pending", joined: "Member", leave: "Leave community", cancel: "Cancel request", owner: "Owner",
    members: "Membership management", approve: "Approve", remove: "Remove member", reject: "Reject request",
    userId: "User ID",
    failed: "Could not complete this action. Try again. Your access may have changed.",
    unavailable: "This community is unavailable or you do not have access.",
    profileRequired: "Save your display name before creating a community.", profile: "My profile", busy: "Working…",
    changed: "Membership updated.", next: "Next page", back: "All communities",
    space: "Community space.", noMembers: "No members or requests on this page.", loading: "Loading communities…",
    rate: "Too many actions. Try again later.", limits: "Name: 1–80 characters. Description: up to 1,000 characters.",
    intro: "Join course and study communities, or start one for your class.",
    searchLabel: "Search communities", searchSubmit: "Search",
    yours: "Your communities", yoursEmpty: "You haven't joined a community yet. Pick one below.",
    yoursFailed: "Your communities couldn't be loaded.", showAllYours: "Show all your communities",
    discover: "Discover", discoverEmpty: "No communities yet", discoverEmptyHint: "Start the first one for your course or study group.",
    needName: "Add a display name before you create a community.", addName: "Add your name",
    createTitle: "Create a community", createIntro: "Give it a clear name so classmates can find it.",
    nameHint: "1–80 characters.", descriptionHint: "Optional. Up to 1,000 characters. Line breaks are kept.",
    publicHint: "Anyone signed in can read it and join.",
    privateHint: "Anyone signed in can find its name and description. Only members you approve can read its posts.",
    cancelCreate: "Cancel", invalidName: "Enter a name of 1–80 characters on one line.", invalidDescription: "Keep the description to 1,000 characters.",
    sectionsLabel: "Community sections", postsTab: "Posts", membersTab: "Members",
    requests: "Join requests", noRequests: "No pending requests.", membersList: "Members", noMemberRows: "No members on this page.",
    noDisplayName: "No display name", searchIn: "Search in this community",
    joinToPost: "Join this community to post in it.", noPosts: "No posts yet", morePosts: "Load more posts",
    nextRequests: "More requests", nextMembers: "More members", firstPage: "Back to the first page",
    joinedDone: "You joined the community.", requestedDone: "Request sent. The owner will review it.",
    leftDone: "You left the community.", cancelledDone: "Request cancelled.",
    approvedDone: "Request approved.", rejectedDone: "Request rejected.", removedDone: "Member removed.",
    loadingPage: "Loading…",
    listFailed: "Communities couldn't be loaded", communityFailed: "This community couldn't be loaded",
    loadFailedBody: "Something went wrong on our side. Try again in a moment.",
    createConflict: "Your earlier attempt may already have created a community. Check Your communities before creating it again.",
  },
  ar: {
    title: "المجتمعات", name: "اسم المجتمع", description: "الوصف", visibility: "الظهور",
    public: "عام", private: "خاص", create: "إنشاء مجتمع", created: "تم إنشاء المجتمع.",
    hint: "يمكن لجميع مستخدمي المنصة المتحقق منهم اكتشاف الاسم والوصف، بما في ذلك المجتمعات الخاصة. المساحات العامة متاحة للقراءة للمستخدمين المتحقق منهم، والمساحات الخاصة تتطلب عضوية معتمدة.",
    empty: "لا توجد مجتمعات بعد.", open: "فتح المجتمع", join: "الانضمام للمجتمع", request: "طلب الانضمام",
    pending: "الطلب قيد الانتظار", joined: "عضو", leave: "مغادرة المجتمع", cancel: "إلغاء الطلب", owner: "المالك",
    members: "إدارة العضوية", approve: "قبول", remove: "إزالة العضو", reject: "رفض الطلب",
    userId: "معرّف المستخدم",
    failed: "تعذر إكمال العملية. حاول مجددًا، فقد تكون صلاحياتك قد تغيرت.",
    unavailable: "هذا المجتمع غير متاح أو ليس لديك صلاحية الوصول.",
    profileRequired: "احفظ اسم العرض قبل إنشاء مجتمع.", profile: "ملفي الشخصي", busy: "جارٍ التنفيذ…",
    changed: "تم تحديث العضوية.", next: "الصفحة التالية", back: "جميع المجتمعات",
    space: "مساحة المجتمع.", noMembers: "لا توجد عضويات أو طلبات في هذه الصفحة.", loading: "جارٍ تحميل المجتمعات…",
    rate: "عمليات كثيرة. حاول مجددًا لاحقًا.", limits: "الاسم: من حرف واحد إلى 80 حرفًا. الوصف: حتى 1000 حرف.",
    intro: "انضم إلى مجتمعات المقررات والدراسة، أو أنشئ مجتمعًا لصفّك.",
    searchLabel: "ابحث في المجتمعات", searchSubmit: "بحث",
    yours: "مجتمعاتك", yoursEmpty: "لم تنضم إلى أي مجتمع بعد. اختر واحدًا مما يلي.",
    yoursFailed: "تعذّر تحميل مجتمعاتك.", showAllYours: "عرض كل مجتمعاتك",
    discover: "اكتشف", discoverEmpty: "لا توجد مجتمعات بعد", discoverEmptyHint: "أنشئ أول مجتمع لمقررك أو لمجموعتك الدراسية.",
    needName: "أضف اسم عرض قبل إنشاء مجتمع.", addName: "أضف اسمك",
    createTitle: "إنشاء مجتمع", createIntro: "اختر اسمًا واضحًا ليجده زملاؤك بسهولة.",
    nameHint: "من حرف واحد إلى 80 حرفًا.", descriptionHint: "اختياري. حتى 1000 حرف، مع الحفاظ على فواصل الأسطر.",
    publicHint: "يمكن لأي مستخدم مسجّل الدخول قراءته والانضمام إليه.",
    privateHint: "يمكن لأي مستخدم مسجّل الدخول رؤية اسمه ووصفه، ولا يقرأ منشوراته إلا الأعضاء الذين توافق عليهم.",
    cancelCreate: "إلغاء", invalidName: "أدخل اسمًا من حرف واحد إلى 80 حرفًا في سطر واحد.", invalidDescription: "اجعل الوصف في حدود 1000 حرف.",
    sectionsLabel: "أقسام المجتمع", postsTab: "المنشورات", membersTab: "الأعضاء",
    requests: "طلبات الانضمام", noRequests: "لا توجد طلبات معلّقة.", membersList: "الأعضاء", noMemberRows: "لا يوجد أعضاء في هذه الصفحة.",
    noDisplayName: "بلا اسم عرض", searchIn: "ابحث في هذا المجتمع",
    joinToPost: "انضم إلى هذا المجتمع لتتمكن من النشر فيه.", noPosts: "لا توجد منشورات بعد", morePosts: "تحميل منشورات أخرى",
    nextRequests: "طلبات أخرى", nextMembers: "أعضاء آخرون", firstPage: "العودة إلى الصفحة الأولى",
    joinedDone: "انضممت إلى المجتمع.", requestedDone: "تم إرسال الطلب، وسيراجعه المالك.",
    leftDone: "غادرت المجتمع.", cancelledDone: "تم إلغاء الطلب.",
    approvedDone: "تم قبول الطلب.", rejectedDone: "تم رفض الطلب.", removedDone: "تمت إزالة العضو.",
    loadingPage: "جارٍ التحميل…",
    listFailed: "تعذّر تحميل المجتمعات", communityFailed: "تعذّر تحميل هذا المجتمع",
    loadFailedBody: "حدث خطأ من جهتنا. حاول مجددًا بعد قليل.",
    createConflict: "ربما أنشأت محاولتك السابقة مجتمعًا بالفعل. تحقّق من «مجتمعاتك» قبل إنشائه مجددًا.",
  },
};
