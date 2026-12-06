import * as XLSX from "xlsx";

export type NamedLookup = {
  guidId: string;
  name: string;
};

export type UserLookup = NamedLookup & {
  userName: string;
};

export type SourceProjectLookup = NamedLookup & {
  subProjectName: string;
};

export type ProjectImportTemplateData = {
  companies: NamedLookup[];
  categories: NamedLookup[];
  modules: NamedLookup[];
  users: UserLookup[];
  sourceProjects: SourceProjectLookup[];
};

type IndexedLookup = NamedLookup & {
  id: number;
};

type DataColumn = {
  header: string;
  howToFill: string;
  listSheet: string;
};

const SHEET = {
  data: "Proje ve Alt Proje",
  guide: "Nasıl Doldurulur",
  subcontractor: "Üstlenici Firmalar",
  customer: "Müşteriler",
  category: "Kategoriler",
  module: "Modüller",
  user: "Kullanıcılar",
  sourceProject: "Kaynak Projeler",
  projectType: "Proje Tipi",
  projectStatus: "Proje Durumu",
  subProjectType: "Alt Proje Tipi",
  active: "Aktif Pasif",
  testData: "Test Verisi",
  copyTasks: "Görevleri Kopyala",
  copyTaskUsers: "Görev Çalışanlarını Kopyala",
  vesaconsUsers: "Vesacons Kullanıcıları",
} as const;

const DATA_COLUMNS: DataColumn[] = [
  {
    header: "Proje Grup No",
    howToFill: "Sizin verdiğiniz grup numarasıdır. Aynı numara tek projedir. Her alt proje için numarayı tekrarlayın.",
    listSheet: "",
  },
  {
    header: "Proje Tanımı",
    howToFill: "Zorunlu serbest metin. Aynı Proje Grup No için ilk satıra yazın.",
    listSheet: "",
  },
  {
    header: "Proje Alt Tanımı",
    howToFill: "Serbest metin. Projenin alt tanımıdır; alt proje kaydı değildir.",
    listSheet: "",
  },
  {
    header: "Açıklama",
    howToFill: "Serbest metin.",
    listSheet: "",
  },
  {
    header: "Riskler",
    howToFill: "Serbest metin.",
    listSheet: "",
  },
  {
    header: "Kaynak ve Raporlar",
    howToFill: "Serbest metin veya adres.",
    listSheet: "",
  },
  {
    header: "Üstlenici Firma Id",
    howToFill: "Tek Id. Üstlenici Firmalar sayfasındaki Yazılacak Id.",
    listSheet: SHEET.subcontractor,
  },
  {
    header: "Müşteri Id",
    howToFill: "Zorunlu. Tek Id. Müşteriler sayfasındaki Yazılacak Id.",
    listSheet: SHEET.customer,
  },
  {
    header: "Kategori Id",
    howToFill: "Tek Id. Kategoriler sayfasındaki Yazılacak Id.",
    listSheet: SHEET.category,
  },
  {
    header: "Proje Sorumlusu Id",
    howToFill: "Tek Id. Kullanıcılar sayfasındaki Yazılacak Id.",
    listSheet: SHEET.user,
  },
  {
    header: "Proje Çalışan Id",
    howToFill: "Birden fazla kişi için 1,2,3 yazın. Kullanıcılar sayfasındaki Yazılacak Id.",
    listSheet: SHEET.user,
  },
  {
    header: "Modül Id",
    howToFill: "Tek Id. Modüller sayfasındaki Yazılacak Id.",
    listSheet: SHEET.module,
  },
  {
    header: "Masraf Durumu",
    howToFill: "Serbest metin.",
    listSheet: "",
  },
  {
    header: "Anlaşılan Sözleşme Eforu (gün)",
    howToFill: "Sayı. Gün cinsinden.",
    listSheet: "",
  },
  {
    header: "Aktif (1) / Pasif (0)",
    howToFill: "Aktif Pasif sayfasındaki Yazılacak Değer. 1 = Aktif, 0 = Pasif.",
    listSheet: SHEET.active,
  },
  {
    header: "Test Verisi (1/0)",
    howToFill: "Test Verisi sayfasındaki Yazılacak Değer. 1 = Evet, 0 = Hayır.",
    listSheet: SHEET.testData,
  },
  {
    header: "Proje Tipi",
    howToFill: "Proje Tipi sayfasındaki Yazılacak Değer.",
    listSheet: SHEET.projectType,
  },
  {
    header: "Proje Durumu",
    howToFill: "Proje Durumu sayfasındaki Yazılacak Değer.",
    listSheet: SHEET.projectStatus,
  },
  {
    header: "Proje Süresi",
    howToFill: "Serbest metin.",
    listSheet: "",
  },
  {
    header: "Proje Destek Süresi",
    howToFill: "Serbest metin.",
    listSheet: "",
  },
  {
    header: "Görevleri Kopyala (1/0)",
    howToFill: "Görevleri Kopyala sayfasındaki Yazılacak Değer. 1 ise Kaynak Proje Id zorunludur.",
    listSheet: SHEET.copyTasks,
  },
  {
    header: "Kaynak Proje Id",
    howToFill: "Tek Id. Kaynak Projeler sayfasındaki Yazılacak Id. Kopyalama 0 ise boş bırakın.",
    listSheet: SHEET.sourceProject,
  },
  {
    header: "Görev Çalışanlarını Kopyala (1/0)",
    howToFill: "Görev Çalışanlarını Kopyala sayfasındaki Yazılacak Değer. 1 = Evet, 0 = Hayır.",
    listSheet: SHEET.copyTaskUsers,
  },
  {
    header: "Alt Proje Adı",
    howToFill: "Alt proje kaydının adı. Boş bırakılırsa bu satırda alt proje açılmaz.",
    listSheet: "",
  },
  {
    header: "Alt Proje Tipi",
    howToFill: "Alt Proje Tipi sayfasındaki Yazılacak Değer.",
    listSheet: SHEET.subProjectType,
  },
  {
    header: "Alt Proje Çalışan Id",
    howToFill: "Birden fazla kişi için 1,2,3 yazın. Kullanıcılar sayfasındaki Yazılacak Id.",
    listSheet: SHEET.user,
  },
  {
    header: "Alt Proje Modül Id",
    howToFill: "Birden fazla modül için 1,2,3 yazın. Modüller sayfasındaki Yazılacak Id.",
    listSheet: SHEET.module,
  },
  {
    header: "Alt Proje Efor (gün)",
    howToFill: "Sayı. Gün cinsinden.",
    listSheet: "",
  },
  {
    header: "Vesacons Kullanıcılarına Açık (1/0)",
    howToFill: "Alt proje satırında zorunlu. 1 = kullanıcı adında vesacons geçen giriş yapmış kullanıcı bu alt projeyi, bağlı projeyi ve müşteriyi görür. 0 = yalnızca alt projeye eklenen çalışanlar görür.",
    listSheet: SHEET.vesaconsUsers,
  },
];

const ENUM_SHEETS: Array<{ name: string; rows: Array<[number, string]> }> = [
  {
    name: SHEET.projectType,
    rows: [
      [1, "Proje"],
      [2, "CR"],
      [3, "Destek"],
    ],
  },
  {
    name: SHEET.projectStatus,
    rows: [
      [6, "Beklemede"],
      [1, "Analiz"],
      [2, "Realization"],
      [3, "UAT"],
      [4, "Cutover"],
      [5, "DONE"],
    ],
  },
  {
    name: SHEET.subProjectType,
    rows: [
      [1, "Proje"],
      [2, "Ek kapsam"],
      [3, "Destek"],
    ],
  },
  {
    name: SHEET.active,
    rows: [
      [1, "Aktif"],
      [0, "Pasif"],
    ],
  },
  {
    name: SHEET.testData,
    rows: [
      [1, "Evet"],
      [0, "Hayır"],
    ],
  },
  {
    name: SHEET.copyTasks,
    rows: [
      [1, "Evet"],
      [0, "Hayır"],
    ],
  },
  {
    name: SHEET.copyTaskUsers,
    rows: [
      [1, "Evet"],
      [0, "Hayır"],
    ],
  },
  {
    name: SHEET.vesaconsUsers,
    rows: [
      [1, "Açık"],
      [0, "Kapalı"],
    ],
  },
];

const compareText = (left: string, right: string) => left.localeCompare(right, "tr");

const indexLookups = (items: NamedLookup[]): IndexedLookup[] => {
  const seen = new Set<string>();
  return items
    .filter((item) => {
      const guidId = item.guidId?.trim();
      if (!guidId || seen.has(guidId)) return false;
      seen.add(guidId);
      return true;
    })
    .map((item) => ({
      guidId: item.guidId.trim(),
      name: item.name?.trim() || "(adsız)",
    }))
    .sort((left, right) => compareText(left.name, right.name))
    .map((item, index) => ({ ...item, id: index + 1 }));
};

const firstId = (items: IndexedLookup[]) => (items.length > 0 ? items[0].id : "");

const joinedIds = (items: IndexedLookup[], take: number) => {
  const count = Math.min(items.length, take);
  if (count === 0) return "";
  return items
    .slice(0, count)
    .map((item) => item.id)
    .join(",");
};

const setColumnWidths = (sheet: XLSX.WorkSheet, rows: unknown[][]) => {
  const columnCount = rows.reduce((max, row) => Math.max(max, row.length), 0);
  sheet["!cols"] = Array.from({ length: columnCount }, (_, columnIndex) => {
    const width = rows.reduce((max, row) => {
      const value = row[columnIndex];
      return Math.max(max, String(value ?? "").length);
    }, 12);
    return { wch: Math.min(width + 2, 56) };
  });
};

const appendSheet = (
  workbook: XLSX.WorkBook,
  name: string,
  rows: unknown[][],
  withFilter = true,
) => {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  setColumnWidths(sheet, rows);
  if (withFilter && rows.length > 1) {
    const lastColumn = XLSX.utils.encode_col(Math.max(rows[0].length - 1, 0));
    sheet["!autofilter"] = { ref: `A1:${lastColumn}${rows.length}` };
  }
  XLSX.utils.book_append_sheet(workbook, sheet, name);
};

const lookupRows = (
  items: IndexedLookup[],
  nameHeader: string,
  extraHeaders: string[],
  extraCells: (item: IndexedLookup) => unknown[],
) => {
  const header = ["Yazılacak Id", "Guid Id", nameHeader, ...extraHeaders];
  const body = items.map((item) => [item.id, item.guidId, item.name, ...extraCells(item)]);
  return [header, ...body];
};

const buildGuideRows = () => [
  ["Proje ve alt proje bu dosyadaki Proje ve Alt Proje sayfasına yazılır."],
  ["Seçmeli alanlara ilgili sayfadaki Yazılacak Id yazılır. Guid Id yazılmaz; sistem Id üzerinden Guid Id bulur."],
  ["Bir alanda birden fazla Id gerekiyorsa 1,2,3 şeklinde virgülle yazın."],
  ["Evet, hayır ve liste alanlarına ilgili sayfadaki Yazılacak Değer yazılır. Her tanım kendi sayfasındadır."],
  ["Aynı Proje Grup No tek projedir. Her satır bir alt projedir. Proje bilgileri ilk satırdan okunur."],
  ["Örnek satırları silip kendi verinizi yazın. Liste sayfalarındaki satırları silmeyin."],
  [],
  ["Sütun", "Nasıl yazılır", "Bakılacak sayfa"],
  ...DATA_COLUMNS.map((column) => [column.header, column.howToFill, column.listSheet]),
];

const buildExampleRows = (
  companies: IndexedLookup[],
  categories: IndexedLookup[],
  modules: IndexedLookup[],
  users: IndexedLookup[],
  sourceProjects: IndexedLookup[],
) => {
  const projectRow = [
    1,
    "ÖRNEK - bu satırları silin",
    "Faz 1",
    "Örnek açıklama",
    "",
    "",
    firstId(companies),
    firstId(companies),
    firstId(categories),
    firstId(users),
    joinedIds(users, 2),
    firstId(modules),
    "Bütçe onaylı",
    20,
    1,
    0,
    1,
    1,
    "6 ay",
    "12 ay",
    sourceProjects.length > 0 ? 1 : 0,
    firstId(sourceProjects),
    0,
    "ÖRNEK Alt Proje 1",
    1,
    firstId(users),
    joinedIds(modules, 2),
    12,
    1,
  ];

  const secondSubProjectRow = [
    1,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "ÖRNEK Alt Proje 2",
    2,
    users.length > 1 ? users[1].id : firstId(users),
    firstId(modules),
    8,
    0,
  ];

  return [projectRow, secondSubProjectRow];
};

export const buildProjectImportWorkbook = (data: ProjectImportTemplateData) => {
  const companies = indexLookups(data.companies);
  const categories = indexLookups(data.categories);
  const modules = indexLookups(data.modules);
  const users = indexLookups(data.users);
  const sourceProjects = indexLookups(data.sourceProjects);
  const usersByGuid = new Map(data.users.map((user) => [user.guidId.trim(), user]));
  const projectsByGuid = new Map(data.sourceProjects.map((project) => [project.guidId.trim(), project]));

  const workbook = XLSX.utils.book_new();
  appendSheet(workbook, SHEET.data, [
    DATA_COLUMNS.map((column) => column.header),
    ...buildExampleRows(companies, categories, modules, users, sourceProjects),
  ]);
  appendSheet(workbook, SHEET.guide, buildGuideRows(), false);
  appendSheet(workbook, SHEET.subcontractor, lookupRows(companies, "Ad", [], () => []));
  appendSheet(workbook, SHEET.customer, lookupRows(companies, "Ad", [], () => []));
  appendSheet(workbook, SHEET.category, lookupRows(categories, "Ad", [], () => []));
  appendSheet(workbook, SHEET.module, lookupRows(modules, "Ad", [], () => []));
  appendSheet(
    workbook,
    SHEET.user,
    lookupRows(users, "Ad Soyad", ["Kullanıcı Adı"], (item) => [usersByGuid.get(item.guidId)?.userName ?? ""]),
  );
  appendSheet(
    workbook,
    SHEET.sourceProject,
    lookupRows(sourceProjects, "Proje Tanımı", ["Proje Alt Tanımı"], (item) => [
      projectsByGuid.get(item.guidId)?.subProjectName ?? "",
    ]),
  );
  for (const enumSheet of ENUM_SHEETS) {
    appendSheet(workbook, enumSheet.name, [["Yazılacak Değer", "Anlamı"], ...enumSheet.rows]);
  }

  return workbook;
};

export const PROJECT_IMPORT_TEMPLATE_FILE_NAME = "Proje-Olusturma-Ornek.xlsx";

export const projectImportSheetNames = SHEET;
export const projectImportDataHeaders = DATA_COLUMNS.map((column) => column.header);
