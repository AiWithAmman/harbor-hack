export interface Stop {
  id: string;
  html: string;
  eye: [number, number, number];
  look: [number, number, number];
  hop?: number; // extra height on the way to the next stop
  axis?: [number, number]; // direction of the bridge deck, east and north
}

const problem = (title: string, text: string, place: string) =>
  `<p class="where">${place}</p><h2>${title}</h2><p>${text}</p>`;

export const stops: Stop[] = [
  {
    id: 'top',
    eye: [-330, 58, 290], look: [40, 8, -70], hop: 16, axis: [-0.437, -0.8995],
    html: `<h1>Harbor Hack</h1><p class="lead">A 5-hour software hackathon at Texas A&amp;M University at Galveston, on Pelican Island.</p><p class="when">Saturday, April 3, 2027 (tentative)</p><a class="btn" href="#join">Sign up</a>`,
  },
  {
    id: 'about',
    eye: [104, 27, -58], look: [-92, 9, -236], hop: 26,
    html: `<h2>Made for every Sea Aggie engineer</h2><p>Code it, analyze data or design a prototype in Figma. No coding experience needed, and AI tools are allowed.</p><p>Teams of 3 or 4. Free to join. Software only.</p>`,
  },
  {
    id: 'problems',
    eye: [-229, 4.4, -196], look: [-204, 1.5, -244], hop: 30,
    html: problem('Flooded routes', 'Report and check safe roads to campus after heavy rain.', 'Problem 1, on Seawolf Parkway'),
  },
  {
    id: 'hurricane',
    eye: [262, 21, -368], look: [150, 7, -462], hop: 40,
    html: problem('Hurricane prep', 'Help new students know what to do before a storm.', 'Problem 2, at the residence halls'),
  },
  {
    id: 'debris',
    eye: [-190, 3.3, 82], look: [-262, 1.7, 62], hop: 24,
    html: problem('Marine debris', 'Report trash spots and sign up cleanup volunteers.', 'Problem 3, in the wetlands'),
  },
  {
    id: 'ferry',
    eye: [-352, 15, 322], look: [-505, 6, 352], hop: 16,
    html: problem('Ferry and bridge traffic', 'Find the best time to leave the island.', 'Problem 4, on the Pelican Island bridge'),
  },
  {
    id: 'dock',
    eye: [-196, 13, 176], look: [-62, 14, 118], hop: 24,
    html: problem('Dock and lab safety', 'Report hazards and show them to staff.', 'Problem 5, at the Texas Clipper Pier'),
  },
  {
    id: 'schedule',
    eye: [44, 8.5, -150], look: [-16, 13.5, -208], hop: 22,
    html: `<h2>One Saturday</h2><table><tr><td>10:00</td><td>Check-in, theme and rules</td></tr><tr><td>10:20</td><td>Finalize teams</td></tr><tr><td>10:30</td><td>Build time, lunch at 12</td></tr><tr><td>1:30</td><td>Submit projects</td></tr><tr><td>1:45</td><td>Demos: 3 minutes plus 1 minute of questions</td></tr><tr><td>2:40</td><td>Judging and awards, done by 3:00</td></tr></table>`,
  },
  {
    id: 'judging',
    eye: [-27, 5.8, -197], look: [-84, 9.6, -208], hop: 34,
    html: `<h2>How you are judged</h2><table><tr><td>Problem understanding</td><td>30</td></tr><tr><td>Usefulness and creativity</td><td>30</td></tr><tr><td>Working demo or prototype</td><td>20</td></tr><tr><td>Pitch and questions</td><td>20</td></tr></table><p>Awards: Best Overall, Best Design, Best Beginner Team. Build during the event, say which AI tools you used and label sample data.</p>`,
  },
  {
    id: 'faq',
    eye: [150, 9, 126], look: [128, 5, 34], hop: 30,
    html: `<h2>Questions</h2><details><summary>Do I need to know how to code?</summary><p>No. A Figma prototype or a data project counts.</p></details><details><summary>Do I need a team?</summary><p>No. We will match you before the event.</p></details><details><summary>What should I bring?</summary><p>A laptop and a charger.</p></details><details><summary>Will there be workshops?</summary><p>Yes, the week before: AI tools, Python, Figma and pitching.</p></details><h3>Sponsors</h3><p>$100 puts your logo on event slides. $250 adds a judge seat. $500 adds a named prize and a short talk.</p>`,
  },
  {
    id: 'join',
    eye: [330, 150, 330], look: [-40, 0, -130],
    html: `<h2>Come build with us</h2><p>Registration opens in February 2027.</p><p>Harbor Hack is a student-organized event at Texas A&amp;M University at Galveston.</p><a class="btn" href="#top">Back to the start</a><p class="credit">Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Sky, textures and scanned models from <a href="https://polyhaven.com">Poly Haven</a>.</p>`,
  },
];
