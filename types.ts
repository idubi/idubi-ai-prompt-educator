
export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  level: number;
  isTyping?: boolean;
}

export interface Level {
  id: number;
  title: string;
  description: string;
  icon: string;
}

export enum GameStatus {
  LOGIN = 'LOGIN',
  SETUP_NEW = 'SETUP_NEW',
  CHOOSE_MISSION = 'CHOOSE_MISSION', 
  IDLE = 'IDLE', 
  PLAYING = 'PLAYING',
  COMPLETED = 'COMPLETED'
}

export type AppStyle = 'PROFESSIONAL' | 'ACADEMIC' | 'GENZ';

export interface StudentProfile {
  id: string; 
  name: string;
  className: string;
  schoolName: string; // New field added
  superMission: string; 
  messages: Message[];
  currentLevel: number;
  levelScores: Record<number, number>; 
  style: AppStyle;
  updatedAt: number;
  attemptedLevels: number[];
}
