import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// -----------------------------------------------------------------------------
// EN (English)
// -----------------------------------------------------------------------------
const en = {
  translation: {
    setup: {
      dashboard: {
        editorialBadge: "🖋️ Editorial Workspace v3.11",
        comicBadge: "Issue #01 - Multiverse Reborn",
        skinLabel: "STUDIO SKIN WORKSPACE",
        skinComic: "⚡ Comic Studio",
        skinEditorial: "🖋️ Writer's Journal",
        proSubtitle: "PROFESSIONAL COGNITIVE NARRATIVE CREATOR",
        proDesc: "Designed for writers, authors, and narrative designers seeking smart procedural story arcs and high-fidelity speech narration.",
        comicSubtitle: "INTELLIGENT DYNAMIC COMICS",
        cloudActive: "⚡ CLOUD CREATIVE WORKSPACE ACTIVE",
        cloudDesc: "Fully Integrated Cloud Storage via Story.Menu. Your characters and epic progress are synchronized live!",
        saveDraft: "💾 Save WIP Draft",
        saving: "SNAPSHOT-SAVING...",
        signOut: "🚪 Sign Out & Landing Page",
        firestoreLive: "SAVED TO YOUR ACCOUNT",
        f1Title: "AI STORY ENGINE",
        f1Desc: "Guided by state-of-the-art multimodal context windows to synthesize adaptive scenario dialogues, actions, and captions.",
        f2Title: "CHARACTER PERSISTENCE",
        f2Desc: "Cast recurring characters from your Vault. Upload portrait templates to propagate coherent visual traits.",
        f3Title: "SHARED MULTIVERSE",
        f3Desc: "Publish, preview, review, and organize custom dynamic comic issues in your personal cloud studio library."
      },
      tabs: {
        generateEditorial: "🌌 NARRATIVE CREATOR",
        generateComic: "Spark Multiverse Generator",
        blueprintEditorial: "🗺️ STORY BLUEPRINT ARCHITECT",
        blueprintComic: "Epic Story Blueprint",
        personaEditorial: "🎭 AI PERSONA TUNING STUDIO",
        personaComic: "Cast DNA Studio",
        libraryEditorial: "📚 PUBLICATION ARCHIVE",
        libraryComic: "My Story Library"
      },
      cast: {
        titleEditorial: "1. CAST REGISTRY",
        titleComic: "1. CHOOSE YOUR CAST",
        descEditorial: "Identify characters to participate in the narrative arc. Upload images of your characters to synchronize consistent physical traits recursively during scenario drafts.",
        descComic: "Upload custom character images to create coherent comic likenesses throughout the adventure. Include a Villain for high-stakes conflicts!"
      },
      buttons: {
        launchEditorial: "🖋️ LAUNCH STORY ENVIRONMENTS",
        launchComic: "🔥 START ADVENTURE !",
        compiling: "COMPILING COGNITIVE BLUEPRINT...",
        crafting: "CRAFTING DIVERSE REALITY...",
        reqEditorial: "⚠️ HERO CAST REQUIRED TO BEGIN",
        reqComic: "⚠️ AWAITING HERO INITIATION..."
      }
    }
  }
};

// -----------------------------------------------------------------------------
// ES (Spanish)
// -----------------------------------------------------------------------------
const es = {
  translation: {
    setup: {
      dashboard: {
        editorialBadge: "🖋️ Espacio de trabajo editorial v3.11",
        comicBadge: "Edición #01 - Multiverso Renacido",
        skinLabel: "ESPACIO DE TRABAJO DEL ESTUDIO",
        skinComic: "⚡ Estudio de Cómic",
        skinEditorial: "🖋️ Diario del Escritor",
        proSubtitle: "CREADOR DE NARRATIVA COGNITIVA PROFESIONAL",
        proDesc: "Diseñado para escritores, autores y diseñadores narrativos que buscan arcos de historias procesales inteligentes y narración de voz de alta fidelidad.",
        comicSubtitle: "CÓMICS DINÁMICOS INTELIGENTES",
        cloudActive: "⚡ ESPACIO DE TRABAJO CREATIVO EN LA NUBE ACTIVO",
        cloudDesc: "Almacenamiento en la nube totalmente integrado a través de Story.Menu. ¡Tus personajes y progreso épico se sincronizan en vivo!",
        saveDraft: "💾 Guardar Borrador WIP",
        saving: "GUARDANDO INSTANTÁNEA...",
        signOut: "🚪 Cerrar Sesión y Página Principal",
        firestoreLive: "CLÚSTER DE STORY.MENU EN VIVO",
        f1Title: "MOTOR DE HISTORIA DE IA",
        f1Desc: "Guiado por ventanas de contexto multimodal de última generación para sintetizar diálogos de escenarios adaptativos, acciones y subtítulos.",
        f2Title: "PERSISTENCIA DE PERSONAJES",
        f2Desc: "Selecciona personajes recurrentes de tu Bóveda. Sube plantillas de retratos para propagar rasgos visuales coherentes.",
        f3Title: "MULTIVERSO COMPARTIDO",
        f3Desc: "Publica, previsualiza, revisa y organiza problemas de cómics dinámicos personalizados en tu biblioteca personal de estudio en la nube."
      },
      tabs: {
        generateEditorial: "🌌 CREADOR DE NARRATIVA",
        generateComic: "Generador de Multiverso Spark",
        blueprintEditorial: "🗺️ ARQUITECTO DE PLANOS DE HISTORIA",
        blueprintComic: "Plano de Historia Épica",
        personaEditorial: "🎭 ESTUDIO DE AJUSTE DE PERSONAJE IA",
        personaComic: "Estudio de ADN de Reparto",
        libraryEditorial: "📚 ARCHIVO DE PUBLICACIÓN",
        libraryComic: "Mi Biblioteca de Historias"
      },
      cast: {
        titleEditorial: "1. REGISTRO DEL ELENCO",
        titleComic: "1. ELIGE TU ELENCO",
        descEditorial: "Identifica personajes para participar en el arco narrativo. Sube imágenes de tus personajes para sincronizar rasgos físicos consistentes recursivamente durante los borradores de escenarios.",
        descComic: "Sube imágenes de personajes personalizadas para crear similitudes de cómics coherentes a lo largo de la aventura. ¡Incluye un villano para conflictos de alto riesgo!"
      },
      buttons: {
        launchEditorial: "🖋️ INICIAR ENTORNOS DE HISTORIA",
        launchComic: "🔥 ¡COMENZAR AVENTURA!",
        compiling: "COMPILANDO PLANO COGNITIVO...",
        crafting: "CREANDO REALIDAD DIVERSA...",
        reqEditorial: "⚠️ SE REQUIERE ELENCO PARA COMENZAR",
        reqComic: "⚠️ ESPERANDO INICIACIÓN DEL HÉROE..."
      }
    }
  }
};

// -----------------------------------------------------------------------------
// JA (Japanese)
// -----------------------------------------------------------------------------
const ja = {
  translation: {
    setup: {
      dashboard: {
        editorialBadge: "🖋️ 編集ワークスペース v3.11",
        comicBadge: "第01号 - マルチバースの再誕",
        skinLabel: "スタジオスキンワークスペース",
        skinComic: "⚡ コミックスタジオ",
        skinEditorial: "🖋️ 作家のジャーナル",
        proSubtitle: "プロフェッショナルな認知物語クリエイター",
        proDesc: "スマートな手続き型ストーリーアークと忠実度の高い音声ナレーションを求める作家、著者、ナラティブデザイナー向けに設計されています。",
        comicSubtitle: "インテリジェントなダイナミックコミック",
        cloudActive: "⚡ クラウドクリエイティブワークスペースアクティブ",
        cloudDesc: "Story.Menuを介した完全に統合されたクラウドストレージ。あなたのキャラクターとエピックな進行状況はライブで同期されます！",
        saveDraft: "💾 WIPドラフトを保存",
        saving: "スナップショットを保存中...",
        signOut: "🚪 サインアウトとランディングページ",
        firestoreLive: "STORY.MENUクラスター稼働中",
        f1Title: "AIストーリーエンジン",
        f1Desc: "適応的なシナリオの対話、アクション、キャプションを合成するための最先端のマルチモーダルコンテキストウィンドウによってガイドされます。",
        f2Title: "キャラクターの永続性",
        f2Desc: "保管庫から繰り返し登場するキャラクターをキャストします。一貫した視覚的特徴を伝播するためにポートレートテンプレートをアップロードします。",
        f3Title: "共有マルチバース",
        f3Desc: "個人のクラウドスタジオライブラリでカスタムダイナミックコミックの発行を公開、プレビュー、レビュー、および整理します。"
      },
      tabs: {
        generateEditorial: "🌌 ナラティブクリエイター",
        generateComic: "スパークマルチバースジェネレーター",
        blueprintEditorial: "🗺️ ストーリーブループリントアーキテクト",
        blueprintComic: "エピックストーリーブループリント",
        personaEditorial: "🎭 AIペルソナチューニングスタジオ",
        personaComic: "キャストDNAスタジオ",
        libraryEditorial: "📚 出版物アーカイブ",
        libraryComic: "マイストーリーライブラリ"
      },
      cast: {
        titleEditorial: "1. キャスト登録",
        titleComic: "1. キャストを選択",
        descEditorial: "物語のアークに参加するキャラクターを特定します。シナリオのドラフト中に一貫した身体的特徴を再帰的に同期させるために、キャラクターの画像をアップロードします。",
        descComic: "冒険全体で一貫したコミックの類似性を作成するために、カスタムキャラクターの画像をアップロードします。ハイステークスの競合のために悪役を含めてください！"
      },
      buttons: {
        launchEditorial: "🖋️ ストーリー環境を起動",
        launchComic: "🔥 冒険を始める！",
        compiling: "認知ブループリントをコンパイル中...",
        crafting: "多様な現実を構築中...",
        reqEditorial: "⚠️ 開始するにはキャストが必要です",
        reqComic: "⚠️ ヒーローの開始を待っています..."
      }
    }
  }
};

import { auto_en, auto_ar, auto_bg, auto_bn, auto_cs, auto_da, auto_de, auto_el, auto_es, auto_fi, auto_fr, auto_he, auto_hi, auto_hr, auto_hu, auto_id, auto_it, auto_ja, auto_ko, auto_ms, auto_nl, auto_no, auto_pl, auto_pt, auto_ro, auto_ru, auto_sk, auto_sv, auto_ta, auto_th, auto_tl, auto_tr, auto_uk, auto_vi, auto_zh_CN, auto_zh_TW } from './autoLocalesAll';
import { core_ar, core_bg, core_bn, core_cs, core_da, core_de, core_el, core_es, core_fi, core_fr, core_he, core_hi, core_hr, core_hu, core_id, core_it, core_ja, core_ko, core_ms, core_nl, core_no, core_pl, core_pt, core_ro, core_ru, core_sk, core_sv, core_ta, core_th, core_tl, core_tr, core_uk, core_vi, core_zh_CN, core_zh_TW } from './coreLocalesAll';
import { sandbox_en, sandbox_ar, sandbox_bg, sandbox_bn, sandbox_cs, sandbox_da, sandbox_de, sandbox_el, sandbox_es, sandbox_fi, sandbox_fr, sandbox_he, sandbox_hi, sandbox_hr, sandbox_hu, sandbox_id, sandbox_it, sandbox_ja, sandbox_ko, sandbox_ms, sandbox_nl, sandbox_no, sandbox_pl, sandbox_pt, sandbox_ro, sandbox_ru, sandbox_sk, sandbox_sv, sandbox_ta, sandbox_th, sandbox_tl, sandbox_tr, sandbox_uk, sandbox_vi, sandbox_zh_CN, sandbox_zh_TW } from './sandboxLocales';
import { sandbox2_en, sandbox2_ar, sandbox2_bg, sandbox2_bn, sandbox2_cs, sandbox2_da, sandbox2_de, sandbox2_el, sandbox2_es, sandbox2_fi, sandbox2_fr, sandbox2_he, sandbox2_hi, sandbox2_hr, sandbox2_hu, sandbox2_id, sandbox2_it, sandbox2_ja, sandbox2_ko, sandbox2_ms, sandbox2_nl, sandbox2_no, sandbox2_pl, sandbox2_pt, sandbox2_ro, sandbox2_ru, sandbox2_sk, sandbox2_sv, sandbox2_ta, sandbox2_th, sandbox2_tl, sandbox2_tr, sandbox2_uk, sandbox2_vi, sandbox2_zh_CN, sandbox2_zh_TW } from './sandbox2Locales';
import { sandbox3_en, sandbox3_ar, sandbox3_bg, sandbox3_bn, sandbox3_cs, sandbox3_da, sandbox3_de, sandbox3_el, sandbox3_es, sandbox3_fi, sandbox3_fr, sandbox3_he, sandbox3_hi, sandbox3_hr, sandbox3_hu, sandbox3_id, sandbox3_it, sandbox3_ja, sandbox3_ko, sandbox3_ms, sandbox3_nl, sandbox3_no, sandbox3_pl, sandbox3_pt, sandbox3_ro, sandbox3_ru, sandbox3_sk, sandbox3_sv, sandbox3_ta, sandbox3_th, sandbox3_tl, sandbox3_tr, sandbox3_uk, sandbox3_vi, sandbox3_zh_CN, sandbox3_zh_TW } from './sandbox3Locales';
import { sandbox4_en, sandbox4_ar, sandbox4_bg, sandbox4_bn, sandbox4_cs, sandbox4_da, sandbox4_de, sandbox4_el, sandbox4_es, sandbox4_fi, sandbox4_fr, sandbox4_he, sandbox4_hi, sandbox4_hr, sandbox4_hu, sandbox4_id, sandbox4_it, sandbox4_ja, sandbox4_ko, sandbox4_ms, sandbox4_nl, sandbox4_no, sandbox4_pl, sandbox4_pt, sandbox4_ro, sandbox4_ru, sandbox4_sk, sandbox4_sv, sandbox4_ta, sandbox4_th, sandbox4_tl, sandbox4_tr, sandbox4_uk, sandbox4_vi, sandbox4_zh_CN, sandbox4_zh_TW } from './sandbox4Locales';
import { sandbox5_en, sandbox5_ar, sandbox5_bg, sandbox5_bn, sandbox5_cs, sandbox5_da, sandbox5_de, sandbox5_el, sandbox5_es, sandbox5_fi, sandbox5_fr, sandbox5_he, sandbox5_hi, sandbox5_hr, sandbox5_hu, sandbox5_id, sandbox5_it, sandbox5_ja, sandbox5_ko, sandbox5_ms, sandbox5_nl, sandbox5_no, sandbox5_pl, sandbox5_pt, sandbox5_ro, sandbox5_ru, sandbox5_sk, sandbox5_sv, sandbox5_ta, sandbox5_th, sandbox5_tl, sandbox5_tr, sandbox5_uk, sandbox5_vi, sandbox5_zh_CN, sandbox5_zh_TW } from './sandbox5Locales';





const resources: any = {
  en,
  'ar': { translation: {} },
  'bg': { translation: {} },
  'bn': { translation: {} },
  'cs': { translation: {} },
  'da': { translation: {} },
  'de': { translation: {} },
  'el': { translation: {} },
  'es': { translation: {} },
  'fi': { translation: {} },
  'fr': { translation: {} },
  'he': { translation: {} },
  'hi': { translation: {} },
  'hr': { translation: {} },
  'hu': { translation: {} },
  'id': { translation: {} },
  'it': { translation: {} },
  'ja': { translation: {} },
  'ko': { translation: {} },
  'ms': { translation: {} },
  'nl': { translation: {} },
  'no': { translation: {} },
  'pl': { translation: {} },
  'pt': { translation: {} },
  'ro': { translation: {} },
  'ru': { translation: {} },
  'sk': { translation: {} },
  'sv': { translation: {} },
  'ta': { translation: {} },
  'th': { translation: {} },
  'tl': { translation: {} },
  'tr': { translation: {} },
  'uk': { translation: {} },
  'vi': { translation: {} },
  'zh-CN': { translation: {} },
  'zh-TW': { translation: {} },
};

const mergeTranslations = (target: any, source: any) => {
  for (const ns of Object.keys(source)) {
    if (!target[ns]) target[ns] = {};
    Object.assign(target[ns], source[ns]);
  }
};

mergeTranslations(resources.en.translation, sandbox_en);
mergeTranslations(resources['ar'].translation, sandbox_ar);
mergeTranslations(resources['bg'].translation, sandbox_bg);
mergeTranslations(resources['bn'].translation, sandbox_bn);
mergeTranslations(resources['cs'].translation, sandbox_cs);
mergeTranslations(resources['da'].translation, sandbox_da);
mergeTranslations(resources['de'].translation, sandbox_de);
mergeTranslations(resources['el'].translation, sandbox_el);
mergeTranslations(resources['es'].translation, sandbox_es);
mergeTranslations(resources['fi'].translation, sandbox_fi);
mergeTranslations(resources['fr'].translation, sandbox_fr);
mergeTranslations(resources['he'].translation, sandbox_he);
mergeTranslations(resources['hi'].translation, sandbox_hi);
mergeTranslations(resources['hr'].translation, sandbox_hr);
mergeTranslations(resources['hu'].translation, sandbox_hu);
mergeTranslations(resources['id'].translation, sandbox_id);
mergeTranslations(resources['it'].translation, sandbox_it);
mergeTranslations(resources['ja'].translation, sandbox_ja);
mergeTranslations(resources['ko'].translation, sandbox_ko);
mergeTranslations(resources['ms'].translation, sandbox_ms);
mergeTranslations(resources['nl'].translation, sandbox_nl);
mergeTranslations(resources['no'].translation, sandbox_no);
mergeTranslations(resources['pl'].translation, sandbox_pl);
mergeTranslations(resources['pt'].translation, sandbox_pt);
mergeTranslations(resources['ro'].translation, sandbox_ro);
mergeTranslations(resources['ru'].translation, sandbox_ru);
mergeTranslations(resources['sk'].translation, sandbox_sk);
mergeTranslations(resources['sv'].translation, sandbox_sv);
mergeTranslations(resources['ta'].translation, sandbox_ta);
mergeTranslations(resources['th'].translation, sandbox_th);
mergeTranslations(resources['tl'].translation, sandbox_tl);
mergeTranslations(resources['tr'].translation, sandbox_tr);
mergeTranslations(resources['uk'].translation, sandbox_uk);
mergeTranslations(resources['vi'].translation, sandbox_vi);
mergeTranslations(resources['zh-CN'].translation, sandbox_zh_CN);
mergeTranslations(resources['zh-TW'].translation, sandbox_zh_TW);
mergeTranslations(resources.en.translation, sandbox2_en);
mergeTranslations(resources['ar'].translation, sandbox2_ar);
mergeTranslations(resources['bg'].translation, sandbox2_bg);
mergeTranslations(resources['bn'].translation, sandbox2_bn);
mergeTranslations(resources['cs'].translation, sandbox2_cs);
mergeTranslations(resources['da'].translation, sandbox2_da);
mergeTranslations(resources['de'].translation, sandbox2_de);
mergeTranslations(resources['el'].translation, sandbox2_el);
mergeTranslations(resources['es'].translation, sandbox2_es);
mergeTranslations(resources['fi'].translation, sandbox2_fi);
mergeTranslations(resources['fr'].translation, sandbox2_fr);
mergeTranslations(resources['he'].translation, sandbox2_he);
mergeTranslations(resources['hi'].translation, sandbox2_hi);
mergeTranslations(resources['hr'].translation, sandbox2_hr);
mergeTranslations(resources['hu'].translation, sandbox2_hu);
mergeTranslations(resources['id'].translation, sandbox2_id);
mergeTranslations(resources['it'].translation, sandbox2_it);
mergeTranslations(resources['ja'].translation, sandbox2_ja);
mergeTranslations(resources['ko'].translation, sandbox2_ko);
mergeTranslations(resources['ms'].translation, sandbox2_ms);
mergeTranslations(resources['nl'].translation, sandbox2_nl);
mergeTranslations(resources['no'].translation, sandbox2_no);
mergeTranslations(resources['pl'].translation, sandbox2_pl);
mergeTranslations(resources['pt'].translation, sandbox2_pt);
mergeTranslations(resources['ro'].translation, sandbox2_ro);
mergeTranslations(resources['ru'].translation, sandbox2_ru);
mergeTranslations(resources['sk'].translation, sandbox2_sk);
mergeTranslations(resources['sv'].translation, sandbox2_sv);
mergeTranslations(resources['ta'].translation, sandbox2_ta);
mergeTranslations(resources['th'].translation, sandbox2_th);
mergeTranslations(resources['tl'].translation, sandbox2_tl);
mergeTranslations(resources['tr'].translation, sandbox2_tr);
mergeTranslations(resources['uk'].translation, sandbox2_uk);
mergeTranslations(resources['vi'].translation, sandbox2_vi);
mergeTranslations(resources['zh-CN'].translation, sandbox2_zh_CN);
mergeTranslations(resources['zh-TW'].translation, sandbox2_zh_TW);
mergeTranslations(resources.en.translation, sandbox3_en);
mergeTranslations(resources['ar'].translation, sandbox3_ar);
mergeTranslations(resources['bg'].translation, sandbox3_bg);
mergeTranslations(resources['bn'].translation, sandbox3_bn);
mergeTranslations(resources['cs'].translation, sandbox3_cs);
mergeTranslations(resources['da'].translation, sandbox3_da);
mergeTranslations(resources['de'].translation, sandbox3_de);
mergeTranslations(resources['el'].translation, sandbox3_el);
mergeTranslations(resources['es'].translation, sandbox3_es);
mergeTranslations(resources['fi'].translation, sandbox3_fi);
mergeTranslations(resources['fr'].translation, sandbox3_fr);
mergeTranslations(resources['he'].translation, sandbox3_he);
mergeTranslations(resources['hi'].translation, sandbox3_hi);
mergeTranslations(resources['hr'].translation, sandbox3_hr);
mergeTranslations(resources['hu'].translation, sandbox3_hu);
mergeTranslations(resources['id'].translation, sandbox3_id);
mergeTranslations(resources['it'].translation, sandbox3_it);
mergeTranslations(resources['ja'].translation, sandbox3_ja);
mergeTranslations(resources['ko'].translation, sandbox3_ko);
mergeTranslations(resources['ms'].translation, sandbox3_ms);
mergeTranslations(resources['nl'].translation, sandbox3_nl);
mergeTranslations(resources['no'].translation, sandbox3_no);
mergeTranslations(resources['pl'].translation, sandbox3_pl);
mergeTranslations(resources['pt'].translation, sandbox3_pt);
mergeTranslations(resources['ro'].translation, sandbox3_ro);
mergeTranslations(resources['ru'].translation, sandbox3_ru);
mergeTranslations(resources['sk'].translation, sandbox3_sk);
mergeTranslations(resources['sv'].translation, sandbox3_sv);
mergeTranslations(resources['ta'].translation, sandbox3_ta);
mergeTranslations(resources['th'].translation, sandbox3_th);
mergeTranslations(resources['tl'].translation, sandbox3_tl);
mergeTranslations(resources['tr'].translation, sandbox3_tr);
mergeTranslations(resources['uk'].translation, sandbox3_uk);
mergeTranslations(resources['vi'].translation, sandbox3_vi);
mergeTranslations(resources['zh-CN'].translation, sandbox3_zh_CN);
mergeTranslations(resources['zh-TW'].translation, sandbox3_zh_TW);
mergeTranslations(resources.en.translation, sandbox4_en);
mergeTranslations(resources['ar'].translation, sandbox4_ar);
mergeTranslations(resources['bg'].translation, sandbox4_bg);
mergeTranslations(resources['bn'].translation, sandbox4_bn);
mergeTranslations(resources['cs'].translation, sandbox4_cs);
mergeTranslations(resources['da'].translation, sandbox4_da);
mergeTranslations(resources['de'].translation, sandbox4_de);
mergeTranslations(resources['el'].translation, sandbox4_el);
mergeTranslations(resources['es'].translation, sandbox4_es);
mergeTranslations(resources['fi'].translation, sandbox4_fi);
mergeTranslations(resources['fr'].translation, sandbox4_fr);
mergeTranslations(resources['he'].translation, sandbox4_he);
mergeTranslations(resources['hi'].translation, sandbox4_hi);
mergeTranslations(resources['hr'].translation, sandbox4_hr);
mergeTranslations(resources['hu'].translation, sandbox4_hu);
mergeTranslations(resources['id'].translation, sandbox4_id);
mergeTranslations(resources['it'].translation, sandbox4_it);
mergeTranslations(resources['ja'].translation, sandbox4_ja);
mergeTranslations(resources['ko'].translation, sandbox4_ko);
mergeTranslations(resources['ms'].translation, sandbox4_ms);
mergeTranslations(resources['nl'].translation, sandbox4_nl);
mergeTranslations(resources['no'].translation, sandbox4_no);
mergeTranslations(resources['pl'].translation, sandbox4_pl);
mergeTranslations(resources['pt'].translation, sandbox4_pt);
mergeTranslations(resources['ro'].translation, sandbox4_ro);
mergeTranslations(resources['ru'].translation, sandbox4_ru);
mergeTranslations(resources['sk'].translation, sandbox4_sk);
mergeTranslations(resources['sv'].translation, sandbox4_sv);
mergeTranslations(resources['ta'].translation, sandbox4_ta);
mergeTranslations(resources['th'].translation, sandbox4_th);
mergeTranslations(resources['tl'].translation, sandbox4_tl);
mergeTranslations(resources['tr'].translation, sandbox4_tr);
mergeTranslations(resources['uk'].translation, sandbox4_uk);
mergeTranslations(resources['vi'].translation, sandbox4_vi);
mergeTranslations(resources['zh-CN'].translation, sandbox4_zh_CN);
mergeTranslations(resources['zh-TW'].translation, sandbox4_zh_TW);
mergeTranslations(resources.en.translation, sandbox5_en);
mergeTranslations(resources['ar'].translation, sandbox5_ar);
mergeTranslations(resources['bg'].translation, sandbox5_bg);
mergeTranslations(resources['bn'].translation, sandbox5_bn);
mergeTranslations(resources['cs'].translation, sandbox5_cs);
mergeTranslations(resources['da'].translation, sandbox5_da);
mergeTranslations(resources['de'].translation, sandbox5_de);
mergeTranslations(resources['el'].translation, sandbox5_el);
mergeTranslations(resources['es'].translation, sandbox5_es);
mergeTranslations(resources['fi'].translation, sandbox5_fi);
mergeTranslations(resources['fr'].translation, sandbox5_fr);
mergeTranslations(resources['he'].translation, sandbox5_he);
mergeTranslations(resources['hi'].translation, sandbox5_hi);
mergeTranslations(resources['hr'].translation, sandbox5_hr);
mergeTranslations(resources['hu'].translation, sandbox5_hu);
mergeTranslations(resources['id'].translation, sandbox5_id);
mergeTranslations(resources['it'].translation, sandbox5_it);
mergeTranslations(resources['ja'].translation, sandbox5_ja);
mergeTranslations(resources['ko'].translation, sandbox5_ko);
mergeTranslations(resources['ms'].translation, sandbox5_ms);
mergeTranslations(resources['nl'].translation, sandbox5_nl);
mergeTranslations(resources['no'].translation, sandbox5_no);
mergeTranslations(resources['pl'].translation, sandbox5_pl);
mergeTranslations(resources['pt'].translation, sandbox5_pt);
mergeTranslations(resources['ro'].translation, sandbox5_ro);
mergeTranslations(resources['ru'].translation, sandbox5_ru);
mergeTranslations(resources['sk'].translation, sandbox5_sk);
mergeTranslations(resources['sv'].translation, sandbox5_sv);
mergeTranslations(resources['ta'].translation, sandbox5_ta);
mergeTranslations(resources['th'].translation, sandbox5_th);
mergeTranslations(resources['tl'].translation, sandbox5_tl);
mergeTranslations(resources['tr'].translation, sandbox5_tr);
mergeTranslations(resources['uk'].translation, sandbox5_uk);
mergeTranslations(resources['vi'].translation, sandbox5_vi);
mergeTranslations(resources['zh-CN'].translation, sandbox5_zh_CN);
mergeTranslations(resources['zh-TW'].translation, sandbox5_zh_TW);
mergeTranslations(resources.en.translation, auto_en);
mergeTranslations(resources['ar'].translation, core_ar);
mergeTranslations(resources['ar'].translation, auto_ar);
mergeTranslations(resources['bg'].translation, core_bg);
mergeTranslations(resources['bg'].translation, auto_bg);
mergeTranslations(resources['bn'].translation, core_bn);
mergeTranslations(resources['bn'].translation, auto_bn);
mergeTranslations(resources['cs'].translation, core_cs);
mergeTranslations(resources['cs'].translation, auto_cs);
mergeTranslations(resources['da'].translation, core_da);
mergeTranslations(resources['da'].translation, auto_da);
mergeTranslations(resources['de'].translation, core_de);
mergeTranslations(resources['de'].translation, auto_de);
mergeTranslations(resources['el'].translation, core_el);
mergeTranslations(resources['el'].translation, auto_el);
mergeTranslations(resources['es'].translation, core_es);
mergeTranslations(resources['es'].translation, auto_es);
mergeTranslations(resources['fi'].translation, core_fi);
mergeTranslations(resources['fi'].translation, auto_fi);
mergeTranslations(resources['fr'].translation, core_fr);
mergeTranslations(resources['fr'].translation, auto_fr);
mergeTranslations(resources['he'].translation, core_he);
mergeTranslations(resources['he'].translation, auto_he);
mergeTranslations(resources['hi'].translation, core_hi);
mergeTranslations(resources['hi'].translation, auto_hi);
mergeTranslations(resources['hr'].translation, core_hr);
mergeTranslations(resources['hr'].translation, auto_hr);
mergeTranslations(resources['hu'].translation, core_hu);
mergeTranslations(resources['hu'].translation, auto_hu);
mergeTranslations(resources['id'].translation, core_id);
mergeTranslations(resources['id'].translation, auto_id);
mergeTranslations(resources['it'].translation, core_it);
mergeTranslations(resources['it'].translation, auto_it);
mergeTranslations(resources['ja'].translation, core_ja);
mergeTranslations(resources['ja'].translation, auto_ja);
mergeTranslations(resources['ko'].translation, core_ko);
mergeTranslations(resources['ko'].translation, auto_ko);
mergeTranslations(resources['ms'].translation, core_ms);
mergeTranslations(resources['ms'].translation, auto_ms);
mergeTranslations(resources['nl'].translation, core_nl);
mergeTranslations(resources['nl'].translation, auto_nl);
mergeTranslations(resources['no'].translation, core_no);
mergeTranslations(resources['no'].translation, auto_no);
mergeTranslations(resources['pl'].translation, core_pl);
mergeTranslations(resources['pl'].translation, auto_pl);
mergeTranslations(resources['pt'].translation, core_pt);
mergeTranslations(resources['pt'].translation, auto_pt);
mergeTranslations(resources['ro'].translation, core_ro);
mergeTranslations(resources['ro'].translation, auto_ro);
mergeTranslations(resources['ru'].translation, core_ru);
mergeTranslations(resources['ru'].translation, auto_ru);
mergeTranslations(resources['sk'].translation, core_sk);
mergeTranslations(resources['sk'].translation, auto_sk);
mergeTranslations(resources['sv'].translation, core_sv);
mergeTranslations(resources['sv'].translation, auto_sv);
mergeTranslations(resources['ta'].translation, core_ta);
mergeTranslations(resources['ta'].translation, auto_ta);
mergeTranslations(resources['th'].translation, core_th);
mergeTranslations(resources['th'].translation, auto_th);
mergeTranslations(resources['tl'].translation, core_tl);
mergeTranslations(resources['tl'].translation, auto_tl);
mergeTranslations(resources['tr'].translation, core_tr);
mergeTranslations(resources['tr'].translation, auto_tr);
mergeTranslations(resources['uk'].translation, core_uk);
mergeTranslations(resources['uk'].translation, auto_uk);
mergeTranslations(resources['vi'].translation, core_vi);
mergeTranslations(resources['vi'].translation, auto_vi);
mergeTranslations(resources['zh-CN'].translation, core_zh_CN);
mergeTranslations(resources['zh-CN'].translation, auto_zh_CN);
mergeTranslations(resources['zh-TW'].translation, core_zh_TW);
mergeTranslations(resources['zh-TW'].translation, auto_zh_TW);

i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: "en", // Default language, overridden by App.tsx URL logic
    fallbackLng: "en",
    interpolation: {
      escapeValue: false // React already escapes values
    }
  });

i18n.on('languageChanged', (lng) => {
  document.documentElement.dir = i18n.dir(lng);
});

export default i18n;
