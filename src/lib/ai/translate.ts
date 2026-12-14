import crypto from 'crypto';
import { prisma } from '../prisma';
import { HelperLanguage } from '../constants';
import { callGeminiJson } from './gemini';

export const HELPER_UI_STRINGS: Record<HelperLanguage, Record<string, string>> = {
  en: {
    portalTitle: 'Helper Portal',
    tabSchedule: 'Meal Schedule',
    tabShop: 'Shopping List',
    tabCash: 'Cash & Receipts',
    sortedLatestFirst: 'Upcoming & recent meals (newest date first)',
    portions: 'portions',
    scaledIngredients: 'Scaled Ingredients',
    cookingSteps: 'Cooking SOP',
    watchVideo: 'Watch Recipe Video',
    noMeals: 'No scheduled meals yet.',
    shoppingWindow: 'Active Shopping Window',
    shoppingNotes: 'Shopping Notes',
    itemsRemaining: 'remaining to buy',
    allChecked: 'All items checked off!',
    noShoppingItems: 'No shopping list generated yet.',
    inPantry: 'In pantry',
    need: 'Need',
    cashFloatBalance: 'Cash Float Balance',
    healthy: 'Healthy',
    lowBalance: 'Low Balance — Tell Boss to Top Up',
    totalGiven: 'Cash Given',
    totalSpent: 'Receipts Spent',
    addReceiptBtn: 'Add Receipt / Cash',
    recentReceipts: 'Recent Receipts',
    noReceipts: 'No receipts uploaded yet.',
    statusReading: 'Reading receipt...',
    statusLogged: 'Logged',
    statusRetake: 'Please retake photo',
    photo1Label: 'Receipt Photo 1',
    photo2Label: 'Receipt Photo 2 (Optional — long receipt)',
    photo3Label: 'Receipt Photo 3 (Optional)',
    noteLabel: 'Note (Optional — for wet market / no receipt)',
    totalPaidLabel: 'Total Paid (SGD $) — if no receipt photo',
    submitReceipt: 'Save & Log Receipt',
    submitting: 'Scanning receipt...',
    cancel: 'Cancel',
    close: 'Close',
    translating: 'Translating recipe steps...',
  },
  tl: {
    portalTitle: 'Helper Portal',
    tabSchedule: 'Iskedyul ng Luto',
    tabShop: 'Listahan ng Bibilhin',
    tabCash: 'Pera at Resibo',
    sortedLatestFirst: 'Mga paparating at kamakailang lulutuin (pinakabagong petsa muna)',
    portions: 'porsyon',
    scaledIngredients: 'Mga Sangkap (Sukat na)',
    cookingSteps: 'Mga Hakbang sa Pagluluto (SOP)',
    watchVideo: 'Panoorin ang Video ng Recipe',
    noMeals: 'Wala pang nakaiskedyul na ulam.',
    shoppingWindow: 'Aktibong Petsa ng Pamimili',
    shoppingNotes: 'Paalala sa Pamimili',
    itemsRemaining: 'natitirang bibilhin',
    allChecked: 'Nabili na ang lahat!',
    noShoppingItems: 'Wala pang listahan ng bibilhin.',
    inPantry: 'Mayroon na sa kusina',
    need: 'Kailangan',
    cashFloatBalance: 'Natitirang Pera (Cash Float)',
    healthy: 'Sapat pa',
    lowBalance: 'Mababa na — Sabihan si Sir/Ma\'am mag-dagdag',
    totalGiven: 'Ibinigay na Pera',
    totalSpent: 'Nagastos sa Resibo',
    addReceiptBtn: 'Mag-upload ng Resibo / Cash',
    recentReceipts: 'Mga Kamakailang Resibo',
    noReceipts: 'Wala pang na-upload na resibo.',
    statusReading: 'Binabasa ang resibo...',
    statusLogged: 'Naitala na',
    statusRetake: 'Pakikunan ulit ng litrato',
    photo1Label: 'Litrato ng Resibo 1',
    photo2Label: 'Litrato ng Resibo 2 (Opsyonal — mahabang resibo)',
    photo3Label: 'Litrato ng Resibo 3 (Opsyonal)',
    noteLabel: 'Tala (Opsyonal — para sa palengke / walang resibo)',
    totalPaidLabel: 'Kabuuang Binayaran (SGD $) — kung walang resibo',
    submitReceipt: 'I-save ang Resibo',
    submitting: 'Binabasa ang resibo...',
    cancel: 'Kanselahin',
    close: 'Isara',
    translating: 'Isinasalin ang mga hakbang...',
  },
  id: {
    portalTitle: 'Portal Asisten',
    tabSchedule: 'Jadwal Masak',
    tabShop: 'Daftar Belanja',
    tabCash: 'Uang & Struk',
    sortedLatestFirst: 'Jadwal masakan terbaru & mendatang (tanggal terbaru di atas)',
    portions: 'porsi',
    scaledIngredients: 'Bahan (Sudah Disesuaikan)',
    cookingSteps: 'Langkah Memasak (SOP)',
    watchVideo: 'Tonton Video Resep',
    noMeals: 'Belum ada jadwal masakan.',
    shoppingWindow: 'Periode Belanja Aktif',
    shoppingNotes: 'Catatan Belanja',
    itemsRemaining: 'belum dibeli',
    allChecked: 'Semua bahan sudah dibeli!',
    noShoppingItems: 'Belum ada daftar belanja.',
    inPantry: 'Stok di dapur',
    need: 'Butuh',
    cashFloatBalance: 'Sisa Uang Belanja (Cash Float)',
    healthy: 'Cukup',
    lowBalance: 'Menipis — Info ke Bos untuk Top Up',
    totalGiven: 'Uang Diberikan',
    totalSpent: 'Total Struk',
    addReceiptBtn: 'Unggah Struk / Tunai',
    recentReceipts: 'Struk Terbaru',
    noReceipts: 'Belum ada struk yang diunggah.',
    statusReading: 'Membaca struk...',
    statusLogged: 'Tercatat',
    statusRetake: 'Mohon foto ulang',
    photo1Label: 'Foto Struk 1',
    photo2Label: 'Foto Struk 2 (Opsional — struk panjang)',
    photo3Label: 'Foto Struk 3 (Opsional)',
    noteLabel: 'Catatan (Opsional — untuk pasar / tanpa struk)',
    totalPaidLabel: 'Total Bayar (SGD $) — jika tanpa foto struk',
    submitReceipt: 'Simpan & Catat Struk',
    submitting: 'Memindai struk...',
    cancel: 'Batal',
    close: 'Tutup',
    translating: 'Menerjemahkan langkah memasak...',
  },
};

export async function getTranslatedRecipe(
  householdId: string,
  recipeId: string,
  language: HelperLanguage
): Promise<{ name: string; sop: string }> {
  const recipe = await prisma.recipe.findUniqueOrThrow({ where: { id: recipeId } });
  if (language === 'en') {
    return { name: recipe.name, sop: recipe.helperSopNotes };
  }

  const sourceHash = crypto
    .createHash('sha256')
    .update(`${recipe.name}||${recipe.helperSopNotes}`)
    .digest('hex')
    .slice(0, 16);

  const cached = await prisma.recipeTranslation.findUnique({
    where: { recipeId_language: { recipeId, language } },
  });

  if (cached && cached.sourceHash === sourceHash) {
    return { name: cached.translatedName, sop: cached.translatedSop };
  }

  const targetLangName = language === 'tl' ? 'Tagalog (Filipino)' : 'Bahasa Indonesia';
  const result = await callGeminiJson<{ translatedName: string; translatedSop: string }>({
    householdId,
    feature: 'translation',
    systemInstruction: `Translate this cooking recipe title and step-by-step kitchen SOP clearly into natural, easy-to-follow ${targetLangName} for a household helper in Singapore. Keep all numeric weights (g, ml, °C, minutes) exact and preserve line breaks and step numbers.`,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: JSON.stringify({
              name: recipe.name,
              sop: recipe.helperSopNotes,
            }),
          },
        ],
      },
    ],
    responseSchema: {
      type: 'OBJECT',
      properties: {
        translatedName: { type: 'STRING' },
        translatedSop: { type: 'STRING' },
      },
      required: ['translatedName', 'translatedSop'],
    },
    temperature: 0.1,
  });

  await prisma.recipeTranslation.upsert({
    where: { recipeId_language: { recipeId, language } },
    update: {
      translatedName: result.translatedName,
      translatedSop: result.translatedSop,
      sourceHash,
    },
    create: {
      recipeId,
      language,
      translatedName: result.translatedName,
      translatedSop: result.translatedSop,
      sourceHash,
    },
  });

  return { name: result.translatedName, sop: result.translatedSop };
}
