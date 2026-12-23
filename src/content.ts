export interface Stop {
  id: string;
  html: string;
  eye: [number, number, number];
  look: [number, number, number];
  narrow?: { eye: [number, number, number]; look: [number, number, number] }; // phone camera
  night: number; // 0 sunset at check-in, 1 full night
  hop?: number; // extra height on the way to the next stop
  axis?: [number, number]; // direction of the bridge deck, east and north
}

export const stops: Stop[] = [
  {
    id: 'top',
    eye: [-330, 58, 290], look: [40, 8, -70], night: 0, hop: 16,
    narrow: { eye: [-352, 60, 306], look: [40, 14, 56] }, axis: [-0.437, -0.8995],
    html: `<h1>Harbor Hack</h1><p class="lead">Five hours to build software that helps our campus and our island.</p><p class="when">Friday night, 7 PM. Date to be announced<br>Texas A&amp;M University at Galveston</p>`,
  },
  {
    id: 'about',
    eye: [-88, 5.6, 22], look: [-28, 7.6, -68], night: 0.1, hop: 46,
    html: `<h2>Open to everyone</h2><p>Teams of 3 or 4. Free to join. Software only.</p>`,
  },
  {
    id: 'build',
    eye: [-352, 15, 322], look: [-505, 6, 352], night: 0.22, hop: 16,
    html: `<h2>Build it your way</h2><p>Write an app, dig into data or design a prototype in Figma.</p><p>You have three hours. AI tools are allowed.</p>`,
  },
  {
    id: 'problems',
    eye: [-27, 9.5, 82], look: [-33.5, 9.8, 110], night: 0.42, hop: 24,
    html: `<h2>The problems stay secret until 7 PM</h2><p>You will see them at check-in, all at the same time. Each one is about real life on our campus and our island.</p>`,
  },
  {
    id: 'schedule',
    eye: [15.6, 10.5, -190.2], look: [-12.5, 13.7, -206.2], night: 0.62, hop: 22,
    narrow: { eye: [6.6, 12.5, -197.6], look: [-12.5, 12.6, -206.2] },
    html: `<h2>One&nbsp;Friday&nbsp;night, 7&nbsp;to&nbsp;midnight</h2><div class="brief"><p class="wide">The plan is on the clock tower.</p><p>Check-in room to be announced.<span class="wide"> You will see the problems and rules there.</span></p><p><span class="wide">Submit your project on Devpost. </span>Demos are 3 minutes, then 1 minute of questions.</p><p class="wide">Judging and awards are done by midnight.</p></div><table><tr><td>7:00</td><td>Check in (room to be announced), see the problems and rules</td></tr><tr><td>7:20</td><td>Finalize teams</td></tr><tr><td>7:30</td><td>Start building</td></tr><tr><td>10:30</td><td>Submit on Devpost</td></tr><tr><td>10:45</td><td>Demos: 3 minutes, then 1 minute of questions</td></tr><tr><td>11:40</td><td>Judging and awards, done by midnight</td></tr></table>`,
  },
  {
    id: 'judging',
    eye: [160, 6, -174], look: [156, 7.4, -214], night: 0.85, hop: 34,
    html: `<h2>What judges look for</h2><table><tr><td>You understand the problem</td><td>30</td></tr><tr><td>It is useful and creative</td><td>30</td></tr><tr><td>The demo or prototype works</td><td>20</td></tr><tr><td>Your pitch and answers</td><td>20</td></tr></table><h3>Awards</h3><p>Best Overall, Best Design and Best Beginner Team. A beginner team has at least half its members at their first hackathon.</p>`,
  },
  {
    id: 'parking',
    eye: [-292, 100, -14], look: [-56, 30, -204], night: 1, hop: 14,
    narrow: { eye: [-345, 122, 58], look: [-150, 74, -128] },
    html: `<h2>Two free places to park</h2><p><b>Lot 1</b> is beside the Academic Complex. Cross the Pelican Island bridge, take the first right into campus and it is on your left.</p><p><b>Lot 2</b> is between the student center and the library. Use it if Lot 1 is full.</p><div class="actions"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=29.315820,-94.819767" target="_blank" rel="noopener">Directions to Lot 1</a><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=29.315706,-94.817196" target="_blank" rel="noopener">Directions to Lot 2</a></div>`,
  },
  {
    id: 'faq',
    eye: [150, 9, 126], look: [128, 5, 34], night: 1, hop: 30,
    html: `<h2>Good to know</h2><details><summary>Who can join?</summary><p>Anyone. You do not have to be a TAMUG student.</p></details><details><summary>Do I need to know how to code?</summary><p>No. A Figma prototype or a data project counts.</p></details><details><summary>Do I need a team?</summary><p>No. We will match you with one before the event.</p></details><details><summary>What should I bring?</summary><p>Your laptop and a charger.</p></details><details><summary>Where do I park?</summary><p>There are two free lots, by the Academic Complex and by the student center. <a href="#parking">See them on the campus</a>.</p></details><details><summary>Will there be food?</summary><p>Yes, snacks are available throughout the hackathon.</p></details><details><summary>How do I submit my project?</summary><p>Post it on Devpost by 10:30 PM. It is free.</p></details><details><summary>What are the rules?</summary><p>Build it during the event, say which AI tools you used and label any sample data.</p></details>`,
  },
  {
    id: 'join',
    eye: [330, 150, 330], look: [-40, 88, -130], night: 1,
    html: `<h2>Come build with us</h2><p>Registration opens in February 2027.</p><a class="btn" href="#top">Back to the start</a>`,
  },
];

export const footer = `<p>Student-organized event at Texas A&amp;M University at Galveston</p>
<p>Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Sky, textures and models from <a href="https://polyhaven.com">Poly Haven</a>.</p>`;

/** Phones, and tablets held upright, get the cameras and sign positions made for a narrow picture. */
export const upright = (): boolean => innerWidth < 800 || innerWidth < innerHeight * 0.9;
