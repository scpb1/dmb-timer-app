import type { WidgetCatalogId } from '@/types/widgets';

export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  TimerSettings: undefined;
  TimerPhoto: undefined;
  ColorThemes: undefined;
};

export type MainTabParamList = {
  Shop: undefined;
  Events: undefined;
  Home: undefined;
  Diary: undefined;
  Trackers: undefined;
  Widgets: undefined;
  Parcels: undefined;
  Support: undefined;
  Centimeter: undefined;
  Pack: undefined;
  Medals: undefined;
};

export type WidgetsStackParamList = {
  WidgetsHome: undefined;
  WidgetEditor: { catalogId: WidgetCatalogId; savedId?: string; flexible?: boolean };
  WidgetBackground: undefined;
};

export type DiaryStackParamList = {
  DiaryHome: undefined;
  Settings: undefined;
  PersonalDiary: { date?: string };
  LetterTheme: { date?: string };
  LetterEditor: {
    date: string;
    themeId: string;
    startFresh?: boolean;
  };
};
