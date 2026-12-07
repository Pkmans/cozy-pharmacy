// ---------- what customers say: personalities, small talk, reactions ----------
const TALK_SPEED = 26;
const PERSONAS = {
  grandparent: {
    voice: { pitch: 210, wave: 'triangle' },
    greet: ['Hello, dear. My doctor sent me with this little note.', 'Good to see you again! My knees told me rain was coming.', 'Oh, hello! I brought you some news from the garden club. And a prescription.', 'Hello, sweetheart. Take your time, I am retired.'],
    chat: ['When I was young, the pharmacy also sold ice cream.', 'My grandson taught me to send emojis. I only use the cat one.', 'I knitted three scarves this week. Do you need a scarf?', 'The tomatoes did well this year. Very well.', 'I still have the first bottle I ever got here. It holds buttons now.'],
    thanks: ['Bless you, dear. Here, a butterscotch for later.', 'You are a treasure. Stay warm tonight.', 'Thank you! I will tell the garden club about you.'],
    idle: ['Mm, this chair is comfy.', 'Is it Tuesday? It feels like a Tuesday.', 'Such a sweet puppy. My old dog snored too.'],
  },
  student: {
    voice: { pitch: 330, wave: 'square' },
    greet: ['Hey! Finals week, so, you know. Here is my prescription.', 'Hi! Sorry, I ran here between classes.', 'Hey there. My roommate says hi. You don\'t know her.', 'Hi! Is it okay if I wait? I have a paper due at midnight.'],
    chat: ['I fell asleep in the library. Twice.', 'This music is better than my study playlist, honestly.', 'I switched my major again. Marine biology now.', 'My cat walked on my keyboard and sent my essay early.', 'Do you know any good noodle places? Asking for me.'],
    thanks: ['Lifesaver! Okay, back to the books.', 'Thanks! You\'re way more organized than me.', 'Amazing, thank you! Wish me luck on my exam.'],
    idle: ['*yawns* Sorry. Long night.', 'I should be studying right now...', 'Wait, is that puppy wearing a bandana? Iconic.'],
  },
  parent: {
    voice: { pitch: 280, wave: 'triangle' },
    greet: ['Hi! The little one is at soccer, so I have twenty minutes.', 'Hello! Quick stop between school pickup and dinner.', 'Hi there. Today has been a whole day already.', 'Hey! I finally have a minute to breathe.'],
    chat: ['My kids built a fort out of every pillow we own.', 'Someone put a crayon in the dryer. It was purple.', 'This is the quietest five minutes of my week.', 'My youngest wants to be a pharmacist now. Or a dinosaur.', 'I promised everyone pancakes tonight.'],
    thanks: ['Thank you! You saved my evening.', 'Perfect. Now, pancakes!', 'You are wonderful. See you next time.'],
    idle: ['Ooh, my phone is buzzing. It\'s the soccer group chat.', 'It smells like cinnamon in here. I love it.', 'I should get a puppy. No. Maybe. No.'],
  },
  nurse: {
    voice: { pitch: 300, wave: 'sine' },
    greet: ['Hi! Just got off a twelve hour shift.', 'Hey, fellow health worker! Here you go.', 'Hello! I like how tidy your counter is.', 'Hi there. My feet would like to sit down.'],
    chat: ['You count pills faster than our night shift.', 'Hot tea and slippers. That\'s my whole plan tonight.', 'We had a patient today who told the best jokes.', 'Your labels are so neat. I appreciate that.'],
    thanks: ['Perfect, thank you. Get some rest too!', 'Great job. Drink some water, okay?', 'Thank you! You make this look easy.'],
    idle: ['I could sleep standing up right now.', 'Is that lo-fi? Good choice.', 'That puppy has the right idea, napping.'],
  },
  artist: {
    voice: { pitch: 360, wave: 'triangle' },
    greet: ['Hello! The light through your window is gorgeous right now.', 'Hi! I painted all day and forgot to eat lunch.', 'Hey! Your shop would make a lovely painting.', 'Hello. I have paint on my sleeve, don\'t mind it.'],
    chat: ['I\'m trying watercolors of rainy streets this month.', 'Your mint wall is such a good green.', 'I sold my first painting last week! A tiny frog.', 'Have you ever noticed how pill colors look like candy?'],
    thanks: ['Lovely! Thank you so much.', 'Thanks! I might sketch your puppy someday.', 'Wonderful. Stay cozy!'],
    idle: ['The clouds look like a whale today.', 'Hmm, I need more blue paint.', 'Those string lights are perfect.'],
  },
  runner: {
    voice: { pitch: 340, wave: 'square' },
    greet: ['Hi! Just finished a 5K. Don\'t mind me.', 'Hey! Quick stop on my cool-down walk.', 'Hello! Race on Saturday, so I need these.', 'Hi! Do you have water? Just kidding. Mostly.'],
    chat: ['I beat my best time today by four seconds!', 'Running in the rain is secretly the best.', 'I\'m training for a half marathon. Send help.', 'My running shoes squeak. Can you hear them?'],
    thanks: ['Thanks! Okay, stretching time.', 'Awesome, thank you! Run you later.', 'Great, thank you! See you at the finish line.'],
    idle: ['*stretches*', 'My legs feel like noodles.', 'I wonder if that puppy likes jogging.'],
  },
  bookworm: {
    voice: { pitch: 250, wave: 'sine' },
    greet: ['Hello. I\'m halfway through a mystery novel, so please hurry. Kidding!', 'Hi! The library was closed, so I came here instead.', 'Hello! I brought a book in case there was a line.', 'Good evening. Lovely weather for reading.'],
    chat: ['The detective just found a clue in a teacup.', 'I read forty books this year. Mostly about ducks.', 'This shop feels like the start of a cozy novel.', 'Do you think the puppy would like to be read to?'],
    thanks: ['Thank you! Back to chapter twelve.', 'Splendid. A happy ending.', 'Thanks so much. Have a quiet evening.'],
    idle: ['*turns a page*', 'Oh, I did not see that twist coming.', 'Just one more chapter...'],
  },
  chef: {
    voice: { pitch: 230, wave: 'triangle' },
    greet: ['Hello! I smell like garlic. Sorry about that.', 'Hi! Dinner rush starts soon, so I snuck out.', 'Hey there! I made too much soup today.', 'Hello! What a nice warm shop.'],
    chat: ['The secret to good soup is patience. And butter.', 'I\'m testing a new cinnamon roll recipe this week.', 'If you ever want dumplings, come by the corner cafe.', 'I burned the first batch of cookies. The second was perfect.'],
    thanks: ['Thank you! Free cookie next time you visit.', 'Perfect, like a good souffle.', 'You\'re a star. Thank you!'],
    idle: ['Mm, I wonder what to cook tomorrow.', 'Is it cinnamon I smell? Lovely.', 'That puppy would love my chicken soup.'],
  },
};
const PERSONA_IDS = Object.keys(PERSONAS);

const LINES = {
  rain: ['Listen to that rain. So relaxing.', 'I forgot my umbrella. Again.', 'Rainy days are the best for tea.', 'The rain sounds lovely from in here.'],
  dry: ['What a nice clear evening.', 'The sky looks like cotton candy.', 'Perfect weather for a walk home.'],
  evening: ['It\'s getting dark so early now.', 'The street lights just came on. Pretty.', 'Almost closing time, right? Thanks for staying open.'],
  wait: ['No rush at all, really.', 'Take your time, I like it here.', 'I\'m happy to wait. The music is nice.', 'It\'s fun to watch you work.'],
  longWait: ['Still here! Still cozy.', 'I\'ll just enjoy the music a bit more.', 'No worries, good things take time.'],
  puppy: ['Aww, look at Biscuit go!', 'That puppy is the cutest thing I\'ve ever seen.', 'Biscuit! What a good pup.', 'Can I pet him later? Please?'],
  ball: ['Ha! Fetch!', 'Look at him chase it!', 'Good catch, Biscuit!'],
  bell: ['Ha! Ding to you too.', 'Ding ding!', 'I love that little bell.'],
  shipment: ['Ooh, a delivery! Like presents.', 'Busy day, huh?'],
  fluAsk: ['Oh, and could I get a flu shot today?', 'Also, I\'d like my flu shot while I\'m here.', 'Oh! Is it flu shot season? I\'ll take one.'],
  fluOnly: ['Hi! Could I get a flu shot, please?', 'Hello! I\'m here for my flu shot. I\'m a little nervous.', 'Hi! The poster says flu shots today?', 'Hey! Time for my yearly flu shot.'],
  fluWalk: ['Over there? Okay!', 'The comfy chair? Lovely.', 'Lead the way!'],
  fluSwab: ['That\'s cold!', 'Ooh, chilly.'],
  fluOuch: ['Eep!', 'Ouch... oh!', 'Ooh!'],
  fluAfter: ['That wasn\'t bad at all!', 'I barely felt that. You\'re good at this.', 'All done? Wow, that was quick!', 'Brave me! Thank you.'],
  fluThanks: ['Thank you! Feeling protected already.', 'Thanks! I\'ll wear my bandage proudly.', 'Wonderful. See you next flu season!'],
};

// Pick a line that wasn't used recently.
const RECENT_LINES = [];
function freshLine(pool) {
  const options = pool.filter((l) => !RECENT_LINES.includes(l));
  const line = pick(options.length ? options : pool);
  RECENT_LINES.push(line);
  if (RECENT_LINES.length > 24) RECENT_LINES.shift();
  return line;
}
function personaFor() {
  const p = pick(PERSONA_IDS);
  const base = PERSONAS[p].voice;
  return { id: p, voice: { pitch: base.pitch * rand(0.88, 1.14), wave: base.wave } };
}
function personaLine(c, kind) {
  return freshLine(PERSONAS[c.persona.id][kind]);
}
// Small talk mixes the customer's own topics with the weather, time and shop.
function smallTalk(c) {
  const pools = [PERSONAS[c.persona.id].chat, PERSONAS[c.persona.id].chat];
  pools.push(G.rain > 0.3 && G.clock > 1075 ? LINES.rain : LINES.dry);
  if (G.clock > 1150) pools.push(LINES.evening);
  pools.push(LINES.wait);
  return freshLine(pick(pools));
}
function idleTalk(c) {
  const waited = c.waitT || 0;
  const pools = [PERSONAS[c.persona.id].idle];
  if (waited > 70) pools.push(LINES.longWait);
  if (G.rain > 0.3 && G.clock > 1075) pools.push(LINES.rain);
  pools.push(LINES.wait);
  return freshLine(pick(pools));
}
