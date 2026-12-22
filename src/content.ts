export interface Problem {
  title: string;
  text: string;
}

export interface Slot {
  time: string;
  what: string;
}

export const problems: Problem[] = [
  { title: 'Flooded routes', text: 'Report and check safe roads to campus after heavy rain.' },
  { title: 'Hurricane prep', text: 'Help new students know what to do before a storm.' },
  { title: 'Marine debris', text: 'Report trash spots and sign up cleanup volunteers.' },
  { title: 'Ferry and bridge traffic', text: 'Find the best time to leave the island.' },
  { title: 'Dock and lab safety', text: 'Report hazards and show them to staff.' },
];

export const schedule: Slot[] = [
  { time: '10:00', what: 'Check-in, theme and rules' },
  { time: '10:20', what: 'Finalize teams' },
  { time: '10:30', what: 'Build time, lunch at 12' },
  { time: '1:30', what: 'Submit projects' },
  { time: '1:45', what: 'Demos: 3 minutes plus 1 minute of questions' },
  { time: '2:40', what: 'Judging and awards, done by 3:00' },
];
