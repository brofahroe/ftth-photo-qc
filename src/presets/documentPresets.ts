import { DocumentHeader, DocumentPage, DocumentType, PagePresetType } from '../types';

export const DEFAULT_HEADER: DocumentHeader = {
  projectName: 'EMR FTTH PROJECT',
  region: '',
  oltName: '',
  clusterName: '',
  clusterId: '',
  headerTitle: '',
  customLeftLogoDataUrl: null,
  customRightLogoDataUrl: null,
  hideRightLogo: false,
};

export function buildHeaderTitle(
  docType: DocumentType,
  header: Pick<DocumentHeader, 'region' | 'oltName' | 'clusterName' | 'clusterId' | 'headerTitle'>
): string {
  const customTitle = header.headerTitle?.trim();
  if (customTitle) {
    return customTitle;
  }

  const label = docType === 'CW_SF' || docType === 'EL_SF' ? 'Subfeeder' : 'Tabel Cluster';
  return `Header ${label}: ${header.region || '—'} / ${header.oltName || '—'} / ${header.clusterName || '—'} (${header.clusterId || '—'})`;
}

export function getElectricalFdtCode(pages: DocumentPage[]): string | null {
  for (const page of pages) {
    if (page.preset !== 'EL_INPUT_SPLITTER' && page.preset !== 'EL_OUTPUT_SPLITTER') continue;
    const fdtLine = page.headerBottomText
      .split('\n')
      .find((line) => /^FDT\b/i.test(line.trim()));
    if (fdtLine) {
      return fdtLine.trim().replace(/^FDT\s*/i, '').replace(/^\((.*)\)$/, '$1');
    }
  }
  return null;
}

export function getNextOutputSplitterNumber(pages: DocumentPage[]): number {
  return (
    pages.reduce((maxNumber, page) => {
      if (page.preset !== 'EL_OUTPUT_SPLITTER') return maxNumber;
      const match = page.headerBottomText.match(/^OUTPUT SPLITTER\s+(\d+)/i);
      return match ? Math.max(maxNumber, Number(match[1])) : maxNumber;
    }, 0) + 1
  );
}

export interface DocumentTypeMeta {
  type: DocumentType;
  label: string;
  shortLabel: string;
  defaultFileName: string;
  description: string;
  badgeColor: string;
}

export const DOCUMENT_TYPES: Record<DocumentType, DocumentTypeMeta> = {
  CW: {
    type: 'CW',
    label: 'FOTO CW (Civil Work — FDT & FAT)',
    shortLabel: 'FOTO CW',
    defaultFileName: 'FOTO CW',
    description: 'Halaman Implementasi (10 kotak), FDT, dan FAT (masing-masing 6 kotak) dalam satu dokumen.',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  CW_SF: {
    type: 'CW_SF',
    label: 'FOTO CW SF (Civil Work — Subfeeder)',
    shortLabel: 'FOTO CW SF',
    defaultFileName: 'FOTO CW SF',
    description: 'Dokumentasi implementasi, FDT, dan Pole SF sesuai format contoh FOTO CW SF.',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  EL: {
    type: 'EL',
    label: 'FOTO EL (Electrical / OPM Redaman)',
    shortLabel: 'FOTO EL',
    defaultFileName: 'FOTO EL',
    description: '4 foto Input Splitter & 8 foto Output Splitter / OPM FAT (1310nm & 1550nm).',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  EL_SF: {
    type: 'EL_SF',
    label: 'FOTO EL SF (Electrical / Subfeeder)',
    shortLabel: 'FOTO EL SF',
    defaultFileName: 'FOTO EL SF',
    description: 'Dokumentasi Input Splitter dan Output Splitter 1–3 untuk 1310nm & 1550nm.',
    badgeColor: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  IMPLE: {
    type: 'IMPLE',
    label: 'FOTO IMPLEMENTASI (Tahapan Pekerjaan)',
    shortLabel: 'FOTO IMPLEMENTASI',
    defaultFileName: 'Foto Imple',
    description: '10 foto per halaman (Grid 2x5): Digging, Instal Pole, Pulling Cable, Accessories, Concrete.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  PL: {
    type: 'PL',
    label: 'FOTO PL (Punchlist BEFORE & AFTER)',
    shortLabel: 'FOTO PL',
    defaultFileName: 'FOTO PL',
    description: 'Dokumentasi foto kondisi BEFORE dan AFTER untuk CW FDT 1, CW FDT 2, atau EL.',
    badgeColor: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface CreatePageOptions {
  preset: PagePresetType;
  /** e.g. "BLA-CPU-D05" for FDT or "S01-A01" for FAT */
  deviceCode?: string;
  /** e.g. 1 for Output Splitter 1 */
  splitterNumber?: number;
  /** e.g. "1310nm" or "1550nm" */
  wavelength?: string;
  /** Custom starting number for splitter/port if needed (default 1) */
  startNumber?: number;
}

export function createDocumentPage(opts: CreatePageOptions): DocumentPage {
  const id = generateId();
  const startNum = opts.startNumber && opts.startNumber > 0 ? opts.startNumber : 1;

  switch (opts.preset) {
    case 'CW_FDT': {
      const code = (opts.deviceCode || 'BLA-CPU-D05').trim();
      const formattedCode = code.startsWith('(') ? code : `(${code})`;
      const labels = [
        'FDT Tertutup',
        'FDT Terbuka',
        'View Full Pole FDT',
        'View Pondasi Pole',
        'View ID/Label Kabel',
        'View ID/Label Pole',
      ];
      return {
        id,
        preset: 'CW_FDT',
        headerTopText: 'PHOTO',
        headerBottomText: `FDT\n${formattedCode}`,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 3,
        descriptionStyle: 'white-center',
        descriptionPrefix: 'Description: ',
        showEmptySlotNumber: false,
        slots: labels.map((description, slotIndex) => ({
          slotIndex,
          description,
          photoId: null,
        })),
      };
    }

    case 'CW_FAT': {
      const code = (opts.deviceCode || 'S01-A01').trim();
      const headerBottom = code.toUpperCase().startsWith('FAT') ? code : `FAT ${code}`;
      const labels = [
        'FAT Tertutup',
        'FAT Terbuka',
        'View Full Pole FAT',
        'View Pondasi Pole',
        'View ID/Label Kabel',
        'View ID/Label Pole',
      ];
      return {
        id,
        preset: 'CW_FAT',
        headerTopText: 'PHOTO',
        headerBottomText: headerBottom,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 3,
        descriptionStyle: 'white-center',
        descriptionPrefix: 'Description: ',
        showEmptySlotNumber: false,
        slots: labels.map((description, slotIndex) => ({
          slotIndex,
          description,
          photoId: null,
        })),
      };
    }

    case 'CW_SF_POLE': {
      const code = (opts.deviceCode || 'Pole SF ext 1').trim();
      return {
        id,
        preset: 'CW_SF_POLE',
        headerTopText: 'PHOTO',
        headerBottomText: `Photo\n${code}`,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 2,
        descriptionStyle: 'white-center',
        descriptionPrefix: 'Description: ',
        showEmptySlotNumber: true,
        slots: [
          'View Full Pole FAT',
          'View Pondasi Pole',
          'View ID/Label Kabel',
          'View ID/Label Pole',
        ].map((description, slotIndex) => ({
          slotIndex,
          description,
          photoId: null,
        })),
      };
    }

    case 'EL_INPUT_SPLITTER': {
      const wl = (opts.wavelength || '1310nm').trim();
      const fdtCode = (opts.deviceCode || 'BLA-CPU-D41').trim();
      const fdtLine = fdtCode.toUpperCase().startsWith('FDT')
        ? fdtCode
        : `FDT (${fdtCode.replace(/^\(|\)$/g, '')})`;
      return {
        id,
        preset: 'EL_INPUT_SPLITTER',
        headerTopText: 'PHOTO',
        headerBottomText: `INPUT SPLITTER -\n${wl}\n${fdtLine}`,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 2,
        descriptionStyle: 'gray-left',
        descriptionPrefix: 'Description : ',
        showEmptySlotNumber: true,
        slots: Array.from({ length: 4 }, (_, i) => ({
          slotIndex: i,
          description: `Splitter ${startNum + i}`,
          photoId: null,
        })),
      };
    }

    case 'EL_OUTPUT_SPLITTER': {
      const splitterNo = opts.splitterNumber ?? 1;
      const wl = (opts.wavelength || '1310nm').trim();
      const wlFormatted = wl.startsWith('(') ? wl : `(${wl})`;
      const fdtCode = (opts.deviceCode || 'BLA-CPU-D41').trim();
      const fdtLine = fdtCode.toUpperCase().startsWith('FDT')
        ? fdtCode
        : `FDT (${fdtCode.replace(/^\(|\)$/g, '')})`;
      return {
        id,
        preset: 'EL_OUTPUT_SPLITTER',
        headerTopText: 'PHOTO',
        headerBottomText: `OUTPUT SPLITTER ${splitterNo}\n${wlFormatted}\n${fdtLine}`,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 4,
        descriptionStyle: 'gray-left',
        descriptionPrefix: 'Description : ',
        showEmptySlotNumber: true,
        slots: Array.from({ length: 8 }, (_, i) => ({
          slotIndex: i,
          description: `Port ${startNum + i}`,
          photoId: null,
        })),
      };
    }

    case 'EL_OPM_FAT': {
      const fatCode = (opts.deviceCode || 'A01 S01').trim();
      const fatHeader = fatCode.toUpperCase().startsWith('OPM FAT')
        ? fatCode
        : fatCode.toUpperCase().startsWith('FAT')
          ? `OPM ${fatCode}`
          : `OPM FAT ${fatCode}`;
      const wl = (opts.wavelength || '1310nm').trim();
      return {
        id,
        preset: 'EL_OPM_FAT',
        headerTopText: 'PHOTO',
        headerBottomText: `${fatHeader}\n${wl}`,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 4,
        descriptionStyle: 'gray-left',
        descriptionPrefix: 'Description : ',
        showEmptySlotNumber: true,
        slots: Array.from({ length: 8 }, (_, i) => ({
          slotIndex: i,
          description: `Port ${startNum + i}`,
          photoId: null,
        })),
      };
    }

    case 'PL_PUNCHLIST': {
      const category = (opts.deviceCode || 'CW FDT 1').trim();
      const slots = Array.from({ length: 6 }, (_, slotIndex) => ({
        slotIndex,
        description: '',
        descriptionPrefix: slotIndex % 2 === 0 ? 'BEFORE :' : 'AFTER :',
        photoId: null,
      }));
      return {
        id,
        preset: 'PL_PUNCHLIST',
        headerTopText: 'PHOTO\nPUNCHLIST',
        headerBottomText: category,
        mergeMiddleHeader: false,
        columns: 2,
        rows: 3,
        descriptionStyle: 'white-left',
        descriptionPrefix: '',
        showEmptySlotNumber: false,
        slots,
      };
    }

    case 'IMPLE_STANDARD':
    default: {
      const labels = [
        'DIGGING POLE',
        'DIGGING POLE',
        'INSTAL POLE',
        'INSTAL POLE',
        'PULLING CABLE',
        'PULLING CABLE',
        'INSTAL ACCESSORIES',
        'INSTAL ACCESSORIES',
        'CONCRETE POLE',
        'CONCRETE POLE',
      ];
      return {
        id,
        preset: 'IMPLE_STANDARD',
        headerTopText: 'PHOTO\nIMPLEMENTASI',
        headerBottomText: '',
        mergeMiddleHeader: true,
        columns: 2,
        rows: 5,
        descriptionStyle: 'white-left',
        descriptionPrefix: 'Description: ',
        showEmptySlotNumber: false,
        slots: labels.map((description, slotIndex) => ({
          slotIndex,
          description,
          photoId: null,
        })),
      };
    }
  }
}

export function getPageDisplayName(page: DocumentPage, index: number): string {
  if (page.mergeMiddleHeader) {
    const clean = page.headerTopText.replace(/\s+/g, ' ').trim();
    return `Hal ${index + 1} — ${clean}`;
  }
  const clean = page.headerBottomText.replace(/\n+/g, ' • ').trim();
  return `Hal ${index + 1} — ${clean || page.headerTopText}`;
}
