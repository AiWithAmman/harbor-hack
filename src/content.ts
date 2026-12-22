export interface Stop {
  id: string;
  html: string;
  eye: [number, number, number];
  look: [number, number, number];
  narrow?: { eye: [number, number, number]; look: [number, number, number] }; // phone camera
  hop?: number; // extra height on the way to the next stop
  axis?: [number, number]; // direction of the bridge deck, east and north
}

const problem = (title: string, text: string, place: string) =>
  `<h2>${title}</h2><p>${text}</p><p class="place">${place}</p>`;

export const stops: Stop[] = [
  {
    id: 'top',
    eye: [-330, 58, 290], look: [40, 8, -70], hop: 16, axis: [-0.437, -0.8995],
    html: `<h1>Harbor Hack</h1><p class="lead">Five hours to build software that helps our campus and our island.</p><p class="when">Saturday, April 3, 2027 (tentative)<br>Texas A&amp;M University at Galveston</p><a class="btn" href="#join">Sign up</a>`,
  },
  {
    id: 'about',
    eye: [104, 27, -58], look: [-92, 9, -236], hop: 26,
    html: `<h2>Open to everyone</h2><p>Write an app, dig into data or design a prototype in Figma. AI tools are allowed.</p><p>Teams of 3 or 4. Free to join. Software only.</p>`,
  },
  {
    id: 'problems',
    eye: [-229, 4.4, -196], look: [-204, 1.5, -244], hop: 30,
    html: problem('Which roads are flooded?', 'Help people report high water and find a safe route to campus.', 'Problem 1: Seawolf Parkway'),
  },
  {
    id: 'hurricane',
    eye: [262, 21, -368], look: [150, 7, -462], hop: 40,
    html: problem('A storm is coming. Now what?', 'Show new students what to do before a hurricane.', 'Problem 2: the residence halls'),
  },
  {
    id: 'debris',
    eye: [-190, 3.3, 82], look: [-262, 1.7, 62], hop: 24,
    html: problem('Clean up the shoreline', 'Help people report trash and sign up to remove it.', 'Problem 3: the campus wetlands'),
  },
  {
    id: 'ferry',
    eye: [-352, 15, 322], look: [-505, 6, 352], hop: 16,
    html: problem('When should I leave the island?', 'Help people beat the bridge and ferry traffic.', 'Problem 4: the Pelican Island bridge'),
  },
  {
    id: 'dock',
    eye: [-196, 13, 176], look: [-62, 14, 118], hop: 24,
    html: problem('Spot a hazard, tell someone', 'Make it easy to report dock and lab dangers to staff.', 'Problem 5: the Texas Clipper Pier'),
  },
  {
    id: 'schedule',
    eye: [44, 8.5, -150], look: [-16, 13.5, -208], hop: 22,
    html: `<h2>One Saturday, 10 to 3</h2><table><tr><td>10:00</td><td>Check in, hear the theme and rules</td></tr><tr><td>10:20</td><td>Finalize teams</td></tr><tr><td>10:30</td><td>Start building, lunch break at 12</td></tr><tr><td>1:30</td><td>Submit on Devpost</td></tr><tr><td>1:45</td><td>Demos: 3 minutes, then 1 minute of questions</td></tr><tr><td>2:40</td><td>Judging and awards, done by 3:00</td></tr></table>`,
  },
  {
    id: 'judging',
    eye: [-27, 5.8, -197], look: [-84, 9.6, -208], hop: 34,
    html: `<h2>What judges look for</h2><table><tr><td>You understand the problem</td><td>30</td></tr><tr><td>It is useful and creative</td><td>30</td></tr><tr><td>The demo or prototype works</td><td>20</td></tr><tr><td>Your pitch and answers</td><td>20</td></tr></table><h3>Awards</h3><p>Best Overall, Best Design and Best Beginner Team. A beginner team has at least half its members at their first hackathon.</p>`,
  },
  {
    id: 'parking',
    eye: [-292, 100, -14], look: [-56, 0, -204], hop: 14,
    narrow: { eye: [-345, 122, 58], look: [-150, 0, -128] },
    html: `<h2>Two free places to park</h2><p><b>Lot 1</b> is beside the Academic Complex. Cross the Pelican Island bridge, take the first right into campus and it is on your left.</p><p><b>Lot 2</b> is between the student center and the library. Use it if Lot 1 is full.</p><div class="actions"><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=29.315820,-94.819767" target="_blank" rel="noopener">Directions to Lot 1</a><a class="btn" href="https://www.google.com/maps/dir/?api=1&destination=29.315706,-94.817196" target="_blank" rel="noopener">Directions to Lot 2</a></div>`,
  },
  {
    id: 'faq',
    eye: [150, 9, 126], look: [128, 5, 34], hop: 30,
    html: `<h2>Good to know</h2><details><summary>Who can join?</summary><p>Anyone. You do not have to be a TAMUG student.</p></details><details><summary>Do I need to know how to code?</summary><p>No. A Figma prototype or a data project counts.</p></details><details><summary>Do I need a team?</summary><p>No. We will match you with one before the event.</p></details><details><summary>What should I bring?</summary><p>Your laptop and a charger.</p></details><details><summary>Where do I park?</summary><p>There are two free lots, by the Academic Complex and by the student center. <a href="#parking">See them on the campus</a>.</p></details><details><summary>Will there be food?</summary><p>Yes, snacks are available throughout the hackathon.</p></details><details><summary>How do I submit my project?</summary><p>Post it on Devpost by 1:30. It is free.</p></details><details><summary>What are the rules?</summary><p>Build it during the event, say which AI tools you used and label any sample data.</p></details><details><summary>Will there be workshops?</summary><p>Yes, the week before: AI tools, Python, Figma and pitching.</p></details><h3>Sponsors</h3><p>$100 for your logo on the event slides, $250 adds a judge seat, $500 adds a named prize and a short talk.</p>`,
  },
  {
    id: 'join',
    eye: [330, 150, 330], look: [-40, 0, -130],
    html: `<h2>Come build with us</h2><p>Registration opens in February 2027.</p><a class="btn" href="#top">Back to the start</a><p class="credit">Student-organized event at Texas A&amp;M University at Galveston. Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. Sky, textures and scanned models from <a href="https://polyhaven.com">Poly Haven</a>.</p>`,
  },
];
