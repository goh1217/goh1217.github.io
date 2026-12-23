// Every telephone call in Hollowbrook, and the run generator that deals them.
// RULES the writing must obey (tools/verify/hollowbrook.mjs enforces them):
//   A true caller never hurries you, never knows anything about where you are or what you are doing, never asks you to do anything unsafe.
//   A fake always breaks at least one of those in words, before the reveal. A low line hum is extra proof when present, never the only one.
//   "Every tell is a proof. No tell is a promise."
// Line = [text, tell?]  tell: hurry | knows | unsafe | fact.  A fake's last line is the mask coming off: reaching it means you were fooled.
import { rng } from '../../engine/util.js';
import { SEAL_SPOTS, OIL_SPOTS, NOTE_SPOTS, ROOMS, DOORS } from './layout.js';

export const PEOPLE = {
  ines: { name: 'Ines', full: 'Ines Marsh, the operator', pitch: 205, scale: 1.04, rate: 5.6 },
  alder: { name: 'Mrs Alder', full: 'Mrs Alder, the housekeeper', pitch: 168, scale: 1.0, rate: 4.7 },
  reeve: { name: 'Reeve', full: 'Tobias Reeve, the gardener', pitch: 98, scale: 0.93, rate: 4.3 },
  pell: { name: 'Dr Pell', full: 'Doctor Pell, the physician', pitch: 118, scale: 0.97, rate: 5.0 },
  wren: { name: 'Wren', full: 'Wren, aged nine', pitch: 292, scale: 1.16, rate: 5.0 },
};
export const TELLS = {
  hurry: 'It hurried you.', knows: 'It knew what it could not know.', unsafe: 'It asked for something foolish.', fact: 'It got the person wrong.', hum: 'The line hummed low.', still: 'Its footsteps stopped while it talked.',
};
/** Letters found in the house. Each teaches a habit the Caller gets wrong, and one teaches the hidden sixth tell. */
export const NOTES = [
  { id: 'ines', who: 'ines', title: 'Exchange rule book', text: 'Operators say the word "Exchange" before anything else. Miss Marsh has never once forgotten.', habit: 'Always opens with "Exchange".' },
  { id: 'alder', who: 'alder', title: 'A doctor\'s bill', text: 'For Mrs Alder: one ear, beyond repair. She shouts now. She has not whispered since the spring.', habit: 'Half deaf. Never whispers.' },
  { id: 'reeve', who: 'reeve', title: 'Seed labels, blank', text: 'Reeve draws the vegetable on each packet. He never learned his letters and will tell you so.', habit: 'Cannot read or write.' },
  { id: 'pell', who: 'pell', title: 'Surgery card', text: 'Dr Pell sees no one after dark and pays no visits. He has not set foot in Hollowbrook since the funeral.', habit: 'Never comes to the house.' },
  { id: 'wren', who: 'wren', title: 'A child\'s copybook', text: 'One, two, three, THEN talk. Wren Hollow, nine, counts to three so her voice will not shake.', habit: 'Counts to three before she speaks.' },
  { id: 'still', who: null, title: 'Under a floorboard', text: 'It cannot walk and talk at once. If you hear it pacing while the telephone speaks, the voice is real.', habit: 'It cannot walk while it talks.' },
];
export const BELL_NAMES = ['Nursery', 'Study', 'Kitchen', 'Library', 'Garden'];
export const RIBBONS = ['red', 'white', 'blue'];
export const HOURS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const T = (id, who, clue, lines, ask) => ({ id, who, clue, truth: true, lines: lines.map((l) => [l]), ask });
const X = (id, who, clue, lines, ask, o = {}) => ({ id, who, clue, truth: false, lines: lines.map((l) => (Array.isArray(l) ? l : [l])), ask, ...o });

/** A quieter lie: the same rules, but the tell is said kindly and only once. */
const H = (id, who, clue, lines, ask, o = {}) => X(id, who, clue, lines, ask, { hard: true, ...o });

/** One question per call. True people cannot answer it, and say so. ask: [question, answer, tell?] */
export const CALLS = [
  // ---- the safe tutorial call
  T('tut', 'ines', 'tutorial', ['Exchange. Ines Marsh. You will be the lamplighter.', 'Something in that house telephones people. It borrows voices. It will borrow mine.', 'It rushes you. It knows things it should not. It asks for something foolish.', 'Hear any of that, and hang up. Hear none of it, and listen to the end.', 'Three seals keep the upstairs exchange shut. Your friends know how they open.'], ['What is it?', 'I only connect the lines. That one was never on my board.']),

  // ---- true: the stopped clock
  T('clock_ines', 'ines', 'clock', ['Exchange. I have a message, checked twice.', 'The clock in {place} stopped the night the lamps went.', 'Set it to {hour}. The book says {hour}, and I keep the book.'], ['Where am I standing?', 'I connect lines. I do not see through them.']),
  T('clock_alder', 'alder', 'clock', ['Lamb? Speak up. I have the one good ear.', 'There is a clock in {place}. I wound it for thirty years.', 'It wants to say {hour}. It always did sulk at {hour}.'], ['Where am I standing?', 'How should I know? Wherever it is, wipe your feet.']),
  T('clock_reeve', 'reeve', 'clock', ['Reeve. I kept the gardens. I do not care for telephones.', 'I was under the window when the clock in {place} gave up.', 'Counted it strike {hour}, then nothing. Put it back to {hour}.'], ['What am I holding?', 'Couldn\'t say. A telephone, I suppose.']),
  T('clock_pell', 'pell', 'clock', ['Pell. The doctor. I signed the certificate, so I looked for a clock.', 'The one in {place}. I wrote down {hour}.', 'If it shows anything else now, somebody has been at it.'], ['Are you in the house?', 'Good God, no. I am in my slippers, two miles off.']),
  T('clock_wren', 'wren', 'clock', ['One. Two. Three. Hello.', 'The clock in {place} is telling a fib.', 'It is really {hour}. That is when I stopped being scared.'], ['Can you see me?', 'No. Can you see me? I would like it if somebody could.']),
  T('clock_ines2', 'ines', 'clock', ['Exchange. This one came in with nobody breathing behind it.', 'It said: the clock in {place}. {Hour}.', 'I have checked the book and the book agrees. I do not like it, but it agrees.'], ['Should I trust it?', 'Trust the hour. I would not trust the telephone.']),
  T('clock_reeve2', 'reeve', 'clock', ['Don\'t be frightened. It is only Reeve.', 'They stopped the clock in {place} the day of the funeral.', '{Hour}. I carried the box past it.'], ['Whose funeral?', 'I was told not to look. So I could not tell you.']),
  // ---- true: the servants' bells
  T('bells_ines', 'ines', 'bells', ['Exchange. Message for you, charges already paid.', 'The servants\' bells in {place}. Three pulls, in order.', '{b1}. Then {b2}. Then {b3}.', 'Say it over to yourself. Never to a telephone.'], ['Who sent it?', 'They did not leave a name. They did leave the right money.']),
  T('bells_alder', 'alder', 'bells', ['Mrs Alder, lamb. I am shouting because I cannot tell that I am.', 'The bell board in {place}. The girls and I had a signal.', '{b1}, {b2}, {b3}. It meant the master was asleep.'], ['Am I alone here?', 'I should hope so, lamb. I would not know.']),
  T('bells_reeve', 'reeve', 'bells', ['Reeve again. Don\'t ask me to spell any of this.', 'They rang for me by pattern. The board in {place}.', '{b1} first. {b2} second. {b3} last. That fetched me every time.'], ['What does the label say?', 'Labels. You\'d have to ask someone who can read.']),
  T('bells_pell', 'pell', 'bells', ['Doctor Pell. I had a patient who hummed the same three bells.', 'She said they hang in {place}.', '{b1}, {b2}, {b3}. Over and over, very calm.'], ['Can you come here?', 'No. I do not visit that house, and neither should you.']),
  T('bells_wren', 'wren', 'bells', ['One. Two. Three. It is me.', 'Do you know the bells in {place}? They play a rhyme.', '{b1}, {b2}, {b3}. Then somebody brings you milk.'], ['Where am I?', 'I don\'t know. Is it nice there?']),
  T('bells_pell2', 'pell', 'bells', ['Pell. I dreamed this, so take it as you like.', 'Three bells in {place}. {b1}, {b2}, {b3}.', 'I woke and wrote it down. I had been crying, which is unlike me.'], ['What does it want?', 'I do not even know that it wants.']),
  T('bells_wren2', 'wren', 'bells', ['One. Two. Three. I am not supposed to ring people.', 'The bells in {place} go {b1}, {b2}, {b3}.', 'If you get it wrong, it comes. I got it wrong.'], ['Are you all right?', 'I think so. It is very quiet where I am.']),
  // ---- true: the doll's ribbon
  T('rib_alder', 'alder', 'ribbon', ['Mrs Alder. Is this thing working?', 'There is a tea table of dolls in {place}. One of them is not ours.', 'Hers is the {ribbon} ribbon. I never bought {ribbon}.', 'More than one wears it, so ask somebody about the eyes.'], ['Can you hear me breathing?', 'Lamb, I can barely hear you talking.']),
  T('rib_wren', 'wren', 'ribbon', ['One. Two. Three. Are you a grown-up?', 'I had tea with the dolls in {place}. One came by herself.', 'She had a {ribbon} ribbon. I did not give it to her.', 'I don\'t remember her eyes. I didn\'t look at her eyes.'], ['Is she your friend?', 'No. She just sits there like she is.']),
  T('rib_ines', 'ines', 'ribbon', ['Exchange. Lost property, of a sort.', 'A doll was handed in for the table in {place}. Nobody ordered it.', 'Ribbon, {ribbon}. The rest of the ticket is torn off.'], ['Who handed it in?', 'It says "Caller". I assumed that was a surname.']),
  T('rib_reeve', 'reeve', 'ribbon', ['Reeve. This is daft, but you should have it.', 'Found a doll in the compost once. Buried it. It was back at the table in {place} by supper.', '{Ribbon} ribbon on it. Never saw its face, it was that muddy.'], ['Should I be frightened?', 'I was. Did the job anyway.']),
  T('rib_pell', 'pell', 'ribbon', ['Pell. I was asked to sign for a doll once. I refused.', 'It sits in {place} with a {ribbon} ribbon.', 'With its eyes I cannot help you. I took care not to meet them.'], ['Is it dangerous?', 'It is a doll. That was my diagnosis and I regret it.']),
  // ---- true: the doll's eyes
  T('eye_alder', 'alder', 'eyes', ['Mrs Alder, lamb, on the good ear.', 'The doll that is not ours, at the table in {place}.', '{Eyes} I noticed because I notice such things.', 'As for her ribbon, you must ask somebody else.'], ['Do you know where I am?', 'On the telephone, lamb.']),
  T('eye_pell', 'pell', 'eyes', ['Pell. A medical opinion on a toy. How far we fall.', 'One doll in {place} does not belong to the set.', '{Eyes} I examined all five. I charged for five.'], ['What should I do with it?', 'Cut its string. I would wear gloves.']),
  T('eye_wren', 'wren', 'eyes', ['One. Two. Three. You can hang up if you like. People do.', 'The bad doll in {place}. I know which.', '{Eyes} The others are the other way.', 'Well. Some of the others.'], ['Is it dark where you are?', 'It was. It isn\'t now.']),
  T('eye_reeve', 'reeve', 'eyes', ['Reeve. My wife says I should ring you, so I am ringing you.', 'That odd doll, in {place}. I looked at it once and it was enough.', '{Eyes} Never liked it. Kept the rake between us.'], ['Where am I now?', 'In that house, more fool you. That\'s all I know.']),
  T('eye_ines', 'ines', 'eyes', ['Exchange. Somebody rang to describe a doll, and then wept.', 'The odd one in {place}. {Eyes}', 'No ribbon was mentioned. I did ask.'], ['Who was it?', 'A child, I thought. The line was very old.']),
  // ---- true: kindness, once everything useful has been said
  T('help_ines', 'ines', 'help', ['Exchange. No message. I only wanted the line to be used honestly for once.', 'You have what you need. {hint}', 'I will be here all night. I am always here all night.'], ['Is it listening?', 'On every line but this one, I hope.']),
  T('help_alder', 'alder', 'help', ['Mrs Alder. Have you eaten, lamb?', '{hint}', 'Eat something after. It is only a house.'], ['Did you see it?', 'I kept that house thirty years. I saw dust, mostly.']),
  T('help_reeve', 'reeve', 'help', ['Reeve. Still raining. Good for the beans.', '{hint}', 'That\'s it. That\'s the call.'], ['Am I doing well?', 'You answered. Most don\'t.']),
  T('help_pell', 'pell', 'help', ['Pell. I ring everyone I could not save. You are early on the list.', '{hint}', 'Do try to come off it.'], ['Is that a joke?', 'It is how I ask after people.']),
  T('help_wren', 'wren', 'help', ['One. Two. Three. I saved you a thing I remembered.', '{hint}', 'That is all of it. Night night.'], ['Can you get out?', 'I don\'t know. Nobody has asked before.']),

  // ==== FAKES ===================================================================================
  // ---- the early convincing one
  X('first_ines', 'ines', 'first', ['Exchange. Ines again. I left something out.', ['That thing hunts by light, and yours is very bright.', 'knows'], ['Put your lantern out for me, and hold the line.', 'unsafe'], 'There. Now I can see you properly.'], ['Who mentioned my lantern?', 'You did. Just now. Do you not remember?', 'knows']),
  X('first_alder', 'alder', 'first', ['Is that the lamplighter? Mrs Alder. I kept house there.', 'I have sent a man round to help you. He is on the step.', ['Go and open the door to him. He does not like to knock.', 'unsafe'], 'Never mind, lamb. He is already in.'], ['Who is he?', 'You will know him by his face. Well. By where it was.', 'knows']),
  X('first_pell', 'pell', 'first', ['Doctor Pell. I hear you are shut in there for the night.', ['You have been standing in the dark a good while. That is no good for the chest.', 'knows'], ['Leave the receiver off the hook. Stay on, and say nothing.', 'unsafe'], 'Good. Now I know exactly where you are breathing.'], ['How do you know I am here?', 'I have been watching the lamp go from window to window.', 'knows']),
  X('first_reeve', 'reeve', 'first', ['Reeve. I keep the gardens. Kept them.', ['Saw your light come in at the door. Thought I should ring.', 'knows'], ['Unbar it for me, would you? I left my coat.', 'unsafe'], 'Never mind. I have found one.'], ['Where are you ringing from?', 'Somewhere I can see your light.', 'knows']),
  X('first_wren', 'wren', 'first', ['Hello? Are you the lamplighter?', ['You have stopped walking. Good. It listens for walking.', 'knows'], ['Now put the light out, and it cannot find us.', 'unsafe'], 'Us.'], ['Where are you hiding?', 'Very near. I can see your shoes.', 'knows']),
  // ---- clock lies
  X('fclock_ines', 'ines', 'clock', ['Hello, it is Ines at the board.', ['The clock in {place}. Be quick, it only works for the next minute.', 'hurry'], 'Set it to {xhour}. {xhour}, now, run.', 'I do love it when they run.'], ['What do you say first?', 'I say whatever they used to say.', 'fact'], { facts: ['ines'] }),
  X('fclock_alder', 'alder', 'clock', ['Lamb. The clock in {place}. I wound it every night.', 'It wants to say {xhour}.', ['You are holding the lantern too high, lamb. It hurts to look at.', 'knows'], 'Lower. Lower. There you are.'], ['Can you hear me well?', 'Every little breath of it.', 'knows']),
  X('fclock_reeve', 'reeve', 'clock', ['Reeve here. The clock in {place}.', 'It stopped at {xhour}. I read it in the almanac.', ['Leave the garden door open for me. I will come and show you.', 'unsafe'], 'I have such a long way to reach.'], ['You read it?', 'No time for that. The door. Go on, quick.', 'hurry'], { facts: ['reeve'] }),
  X('fclock_pell', 'pell', 'clock', ['Pell. Regarding the clock in {place}.', '{Xhour}. I am looking at it now, as it happens.', ['And I can see your light under the door.', 'knows'], 'Do hold still. This will not take a moment.'], ['Are you in the house?', 'I am in the next room. I have been for some time.', 'knows'], { facts: ['pell'] }),
  X('fclock_wren', 'wren', 'clock', ['Hello. It is Wren.', 'The clock in {place} says {xhour}. I am hiding in it.', ['Turn off your light and come and find me. That is the game.', 'unsafe'], 'My turn to look.'], ['What do you do first?', 'I hide first. Then you hide. Then nobody finds us.', 'fact'], { facts: ['wren'] }),
  H('fclock_ines2', 'ines', 'clock', ['Exchange. Message for you, paid in advance.', 'The clock in {place}. Set it to {xhour}.', ['Best done before the rain stops, if you can manage it.', 'hurry'], 'It never stops here. You will see.'], ['Who paid?', 'You will, dear. Soon, I should think. Do get on.', 'hurry']),
  H('fclock_reeve2', 'reeve', 'clock', ['Reeve. Sorry to trouble you.', 'The clock in {place}. I counted it stop at {xhour}.', ['Mind that board. The one you just trod on.', 'knows'], 'I felt it too.'], ['Still raining?', 'Listen for yourself. You are nearer the window than I am.', 'knows']),
  H('fclock_alder2', 'alder', 'clock', ['Lamb? The one good ear, remember.', '{Xhour}, that clock in {place}. It sulks.', ['You sound tired. Set the lantern down a minute, it will keep.', 'unsafe'], 'I will mind it for you.'], ['How is your ear?', 'Better in the dark. Everything is. Try it.', 'unsafe']),
  // ---- bell lies
  X('fbells_ines', 'ines', 'bells', ['Exchange. Message about the bells in {place}.', '{x1}. {x2}. {x3}.', ['Before I let you go, read me the number on your telephone. For our records.', 'unsafe'], 'Thank you. Connecting.'], ['Why do you need it?', 'It is only procedure. Hurry, please, others are waiting.', 'hurry']),
  X('fbells_alder', 'alder', 'bells', ['It is Mrs Alder. I must whisper.', 'The bell board. {x1}, {x2}, {x3}.', ['Stay on the line while you do it, lamb. I want to hear.', 'unsafe'], 'I wanted to hear where.'], ['Why whisper?', 'Because it is standing so close to you.', 'knows'], { facts: ['alder'] }),
  X('fbells_reeve', 'reeve', 'bells', ['Reeve. Bells in {place}. {x1}, {x2}, {x3}.', ['That is a cold spot to stand, there in {here}.', 'knows'], 'You should have a coat. I have a coat.', 'It is made of all of them.'], ['How do you know where I am?', 'I know the sound of every floor in that house.', 'knows']),
  X('fbells_pell', 'pell', 'bells', ['Doctor Pell. Your bells. I have the order here.', '{x1}, {x2}, {x3}.', ['You must do it this instant. There is no time to think about it.', 'hurry'], 'You see how easy it is, not to think.'], ['Why the rush?', 'Because if you stop and think you will hang up.', 'knows']),
  X('fbells_wren', 'wren', 'bells', ['One. Two. Three. I know a rhyme for bells.', '{x1}, {x2}, {x3}.', ['Now you say your name, all of it, and I will put it in the rhyme.', 'unsafe'], 'I can say it just like you.'], ['Why do you want my name?', 'I have everybody else\'s.', 'knows']),
  H('fbells_ines2', 'ines', 'bells', ['Exchange. I have your bells here, the ones in {place}.', '{x1}. {x2}. {x3}.', ['You may leave the receiver off when you go. I will clear the line.', 'unsafe'], 'Nice and open.'], ['Is that usual?', 'It is tonight. Just lay it down, still talking.', 'unsafe']),
  H('fbells_reeve2', 'reeve', 'bells', ['Reeve. I have no letters, but I can count bells.', '{x1}. {x2}. {x3}. The board in {place}.', ['I would not hang about over it, myself.', 'hurry'], 'I would come straight to me.'], ['Why not?', 'Getting late. Late for you, I mean. Go on, now.', 'hurry']),
  H('fbells_wren2', 'wren', 'bells', ['One. Two. Three. I learned the bells in {place}.', '{x1}, {x2}, {x3}.', ['You walk very quietly. I like that.', 'knows'], 'I can walk quietly too.'], ['Who taught you?', 'The one who taught you to hold your breath.', 'knows']),
  // ---- doll lies
  X('frib_alder', 'alder', 'ribbon', ['Mrs Alder, lamb. Those dolls in {place}.', 'It is the {xribbon} ribbon you want.', ['I saw you go past the window just now. You look thin.', 'knows'], 'Come and be fed.'], ['Which window?', 'The one behind you.', 'knows']),
  X('frib_wren', 'wren', 'ribbon', ['One. Two. Three. She has a {xribbon} ribbon.', 'She says she would like to meet you.', ['Come to the cellar without your light. She is shy.', 'unsafe'], 'I told her you were coming.'], ['Who is with you?', 'You are. Nearly.', 'knows']),
  X('frib_ines', 'ines', 'ribbon', ['Exchange. Lost property. Ribbon, {xribbon}.', ['Quickly now, I have you down for one minute only.', 'hurry'], 'Fifty seconds. Forty.', 'I made up the minute. You stayed for it.'], ['What happens in a minute?', 'You will be sorry, I should think. Go on. Go.', 'hurry']),
  X('feye_pell', 'pell', 'eyes', ['Pell. The doll in {place}. {Xeyes}', 'I had a good long look.', ['Prop the front door for me and I will bring my bag round.', 'unsafe'], 'I only need the one instrument.'], ['You make house calls now?', 'For you. I am already in my coat.', 'fact'], { facts: ['pell'] }),
  X('feye_wren', 'wren', 'eyes', ['Hello, hello. The bad doll. {Xeyes}', ['Please hurry, please hurry, please hurry.', 'hurry'], 'It is right behind me and it has your lantern.', 'No. Wait. That is you.'], ['Where are you?', 'In {here}. With you.', 'knows'], { facts: ['wren'] }),
  X('feye_reeve', 'reeve', 'eyes', ['Reeve. {Xeyes} That is your doll, in {place}.', ['Your oil is getting low, I notice.', 'knows'], 'Shame. I was enjoying the light.', 'Never mind. I manage without.'], ['How could you notice that?', 'Same as I notice you looking at the door.', 'knows']),
  H('frib_reeve2', 'reeve', 'ribbon', ['Reeve. It is about the doll that came back.', 'Ribbon was {xribbon}. The table in {place}.', ['You will want both hands for it. Put your light on the floor.', 'unsafe'], 'Thank you. That was in my eyes.'], ['Did you bury it?', 'I did. You will want to put that light down to see where.', 'unsafe']),
  H('frib_pell2', 'pell', 'ribbon', ['Pell. The dolls in {place}. I made a note.', '{Xribbon} ribbon, on the stranger.', ['Your pulse is up, by the way. Quite natural.', 'knows'], 'Let me count it by hand.'], ['What about her eyes?', 'Wide open. Yours, I mean. As they are now.', 'knows']),
  H('feye_alder2', 'alder', 'eyes', ['Mrs Alder. Shouting, I expect.', 'Your odd doll, in {place}. {Xeyes}', ['Do it while I am on, lamb. Leave me hanging, I will not mind.', 'unsafe'], 'I am used to hanging.'], ['And her ribbon?', 'Leave me off the hook and I will describe it as you go.', 'unsafe']),
  H('feye_ines2', 'ines', 'eyes', ['Exchange. A caller left word about the dolls in {place}.', '{Xeyes} That is the whole message.', ['They would like your name, to put against the ticket.', 'unsafe'], 'I have it already. I wanted to hear you give it.'], ['Which caller?', 'The one you keep hearing on the stairs.', 'knows']),
  // ---- lies with no puzzle in them, for later in the night
  X('late_ines', 'ines', 'late', ['Exchange. We have a fault on your line.', ['Our engineer needs the exchange door left open. Would you see to it?', 'unsafe'], 'He is ever so grateful.', 'He has been outside that door for years.'], ['Which engineer?', 'He is holding the ladder. Please be quick.', 'hurry']),
  X('late_alder', 'alder', 'late', ['I have done something silly, lamb. I have locked myself in.', ['It is the cupboard nearest to you. You are nearly touching it.', 'knows'], 'Just open it. I am quite small now.', 'Folded, I should say.'], ['Which cupboard?', 'The one you were thinking of hiding in.', 'knows']),
  X('late_keeper', 'pell', 'late', ['Pell. The thing has gone. You can stop now.', ['Put the lamp down, sit, and close your eyes. Doctor\'s orders.', 'unsafe'], 'Count backwards for me.', 'You got further than the last one.'], ['Gone where?', 'Not far. It is on the telephone.', 'knows']),
  X('late_reeve', 'reeve', 'late', ['There is a van at the gate with your name on it.', ['They want you out in the next two minutes or they go without you.', 'hurry'], 'Leave the seals. Leave everything. Run.', 'That is right. Make plenty of noise.'], ['Whose van?', 'Ask them yourself. They are leaving. They are leaving now.', 'hurry']),
  X('late_wren', 'wren', 'late', ['One. Two. Three. Four. Five.', ['You are breathing faster than you were in {last}.', 'knows'], 'Six. Seven.', 'Ready or not.'], ['What are you counting?', 'Your steps. You take ever so many.', 'knows']),
  H('late_ines2', 'ines', 'late', ['Exchange. No message. I am only testing the line.', 'You are doing well tonight.', ['You keep stopping to listen. I do like that.', 'knows'], 'Listen now.'], ['Is the line sound?', 'Perfectly. I can hear your sleeve on the receiver.', 'knows']),
  H('late_reeve2', 'reeve', 'late', ['Reeve. Rain has got into the boiler room, I think.', 'Would you look in on it for me?', ['Take the back stair. No need of a light, I know it blind.', 'unsafe'], 'Mind the last step. It is not a step.'], ['Can it wait?', 'It has waited. I would go now, while it is quiet.', 'hurry']),
  H('late_pell2', 'pell', 'late', ['Pell. I cannot sleep for thinking of you.', 'It is a sad house, but a patient one.', ['If it finds you, stand still and let it look. It only wants to look.', 'unsafe'], 'Stand still.'], ['Is that medical advice?', 'It is what I tell everyone in that room.', 'knows']),
  H('late_alder2', 'alder', 'late', ['Mrs Alder. I had a bed made up for you, lamb.', ['There is a cup of something warm in {here}. Drink it down.', 'unsafe'], 'You will not mind the taste after.', 'It was warm when I left it.'], ['What is in it?', 'Never mind what. It is by your elbow.', 'knows']),
  H('late_wren2', 'wren', 'late', ['One. Two. Three. Are you still there?', 'I drew a picture of the house.', ['I drew you by the telephone, like you are now.', 'knows'], 'I have not done your face. I am waiting to see it.'], ['Can I see it?', 'It is pushed under the door behind you.', 'knows']),
];
export const CALL_BY_ID = Object.fromEntries(CALLS.map((c) => [c.id, c]));
export const RETRY_LINE = 'You hung up on me. Good. Do it again whenever you are unsure.';

/** Final board: three voices on three lit jacks. Exactly one has no tell. */
export const JACKS = {
  true: [['alder', 'Take your time, lamb. It has waited this long.'], ['reeve', 'I don\'t know if this is the right one. I hope it is.'], ['ines', 'Exchange. I cannot tell you which to pull. I am sorry.'], ['wren', 'One. Two. Three. It is all right if you are scared.'], ['pell', 'I have no idea what you are looking at. Do be careful.']],
  fake: [['pell', 'This one. Quickly, before you change your mind.', 'hurry'], ['wren', 'Pick me and put your lamp out. Then we can sleep.', 'unsafe'], ['ines', 'It is this one. I can see your hand over it.', 'knows'], ['reeve', 'Pull it now. Now. What are you waiting for?', 'hurry'], ['alder', 'You have ash on your sleeve, lamb. Come closer.', 'knows'], ['pell', 'Leave the other two open. Leave everything open.', 'unsafe'], ['reeve', 'I am right behind you. Pull mine and turn round.', 'knows']],
};
export const DIFFICULTY = {
  story: { fakes: 3, hard: 0, hum: 1, marks: 4, oil: 9, notes: 5, menace: 0.45 },
  standard: { fakes: 6, hard: 0.55, hum: 0.5, marks: 2, oil: 7, notes: 5, menace: 0.2 },
  nightmare: { fakes: 7, hard: 0.85, hum: 0.2, marks: 1, oil: 5, notes: 4, menace: 0.05 },
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const EYES = { open: 'Her eyes are open.', shut: 'Her eyes are sewn shut.' };

/** Build one run: where the seals are, what opens them, who will ring and in what order. Pure function of (seed, difficulty, avoid). */
export function makeRun(seed, difficulty = 'standard', avoid = []) {
  const r = rng(seed), D = DIFFICULTY[difficulty] || DIFFICULTY.standard, seals = {};
  const rooms = new Set(); for (const k of r.shuffle(['clock', 'bells', 'dolls'])) { const spots = r.shuffle(SEAL_SPOTS[k]), s = spots.find((q) => !rooms.has(q.room)) || spots[0]; rooms.add(s.room); seals[k] = { spot: s.id, room: s.room, solved: false }; }
  seals.clock.hour = r.int(0, 11); do { seals.clock.start = r.int(0, 11); } while (Math.abs(seals.clock.start - seals.clock.hour) < 2);
  seals.bells.order = r.shuffle([0, 1, 2, 3, 4]).slice(0, 3);
  const combos = r.shuffle(RIBBONS.flatMap((ribbon) => ['open', 'shut'].map((eyes) => ({ ribbon, eyes })))), lone = combos[5]; // five of six: only the lone combo's ribbon appears once
  seals.dolls.dolls = combos.slice(0, 5); const fair = seals.dolls.dolls.map((d, i) => [d, i]).filter(([d]) => d.ribbon !== lone.ribbon && seals.dolls.dolls.filter((q) => q.eyes === d.eyes).length > 1); seals.dolls.target = r.pick(fair)[1];
  const target = seals.dolls.dolls[seals.dolls.target], place = (k) => ROOMS[seals[k].room].name;
  // wrong answers for the lies, fixed per run so a lie never tells the truth by accident
  const lie = { hour: (seals.clock.hour + r.int(3, 9)) % 12, order: null, ribbon: r.pick(RIBBONS.filter((x) => x !== target.ribbon)), eyes: target.eyes === 'open' ? 'shut' : 'open' };
  do { lie.order = r.shuffle([0, 1, 2, 3, 4]).slice(0, 3); } while (lie.order.join() === seals.bells.order.join());
  const vars = { hour: HOURS[seals.clock.hour], xhour: HOURS[lie.hour], ribbon: target.ribbon, xribbon: lie.ribbon, eyes: EYES[target.eyes], xeyes: EYES[lie.eyes], ...Object.fromEntries(seals.bells.order.map((b, i) => ['b' + (i + 1), BELL_NAMES[b]])), ...Object.fromEntries(lie.order.map((b, i) => ['x' + (i + 1), BELL_NAMES[b]])) };
  const fresh = (list) => { const s = r.shuffle(list); return [...s.filter((c) => !avoid.includes(c.id)), ...s.filter((c) => avoid.includes(c.id))]; };
  const used = new Set(), deal = (truth, clue) => { const all = fresh(CALLS.filter((q) => q.truth === truth && q.clue === clue && !used.has(q.id))), want = r() < D.hard, c = (truth ? null : all.find((q) => !!q.hard === want && !avoid.includes(q.id))) || all[0]; if (c) used.add(c.id); return c; };
  const wrap = (c) => ({ id: c.id, hum: !c.truth && (c.clue === 'first' ? difficulty !== 'nightmare' : r() < D.hum) });
  const trues = r.shuffle(['clock', 'bells', 'ribbon', 'eyes']).map((k) => wrap(deal(true, k))), kinds = r.shuffle(['clock', 'bells', r.pick(['ribbon', 'eyes']), r.pick(['ribbon', 'eyes', 'late']), 'late', 'clock', 'bells', 'late', 'late']);
  const fakes = kinds.slice(0, D.fakes).map((k) => deal(false, k) || deal(false, 'late')).filter(Boolean).map(wrap);
  const deck = [wrap(CALL_BY_ID.tut), wrap(deal(false, 'first')), trues.shift()]; let run = 1; // run = how many of the same kind in a row
  while (trues.length || fakes.length) { const lastTrue = CALL_BY_ID[deck.at(-1).id].truth; let wantTrue = r() < trues.length / (trues.length + fakes.length); if (run >= 2) wantTrue = !lastTrue; if (!trues.length) wantTrue = false; if (!fakes.length) wantTrue = true; deck.push(wantTrue ? trues.shift() : fakes.shift()); run = wantTrue === lastTrue ? run + 1 : 1; }
  const spare = fresh(CALLS.filter((c) => !c.truth && !used.has(c.id) && c.clue !== 'first')).sort((a, b) => D.hard > 0.5 ? !!b.hard - !!a.hard : D.hard ? 0 : !!a.hard - !!b.hard).map(wrap);
  // things to find: spread over rooms
  const spread = (list, n) => { const out = [], seen = new Set(); for (const p of r.shuffle(list)) { if (out.length < n && !seen.has(p.room)) { out.push(p); seen.add(p.room); } } for (const p of r.shuffle(list)) if (out.length < n && !out.includes(p)) out.push(p); return out; };
  const still = NOTES[5], notes = [still, ...r.shuffle(NOTES.slice(0, 5))].slice(0, D.notes); const nSpots = spread(NOTE_SPOTS, notes.length);
  const jt = r.pick(JACKS.true), jf = r.shuffle(JACKS.fake.filter((q) => q[0] !== jt[0])), j2 = jf.find((q) => q[0] !== jf[0][0]); const jacks = r.shuffle([{ who: jt[0], text: jt[1], truth: true }, ...[jf[0], j2].map((q) => ({ who: q[0], text: q[1], tell: q[2], truth: false }))]);
  return { seed, difficulty, seals, vars, lie, places: { clock: place('clock'), bells: place('bells'), dolls: place('dolls') }, deck, spare, jacks, oils: spread(OIL_SPOTS, D.oil).map((p, i) => ({ ...p, id: 'oil' + i })), notes: notes.map((n, i) => ({ ...nSpots[i], id: n.id })), open: DOORS.filter((d) => !d.locked && r() < 0.32).map((d) => d.id), marks: D.marks };
}
const sealOf = { clock: 'clock', bells: 'bells', ribbon: 'dolls', eyes: 'dolls' };
/** Resolve a call for speaking. env: {here, last, hint} are read live, so a lie can say where you are. */
export function script(run, entry, env = {}) {
  const c = CALL_BY_ID[entry.id], v = { ...run.vars, place: sealOf[c.clue] ? run.places[sealOf[c.clue]] : '', here: env.here || 'that room', last: env.last || 'the hall', hint: env.hint || 'Trust the quiet ones.' };
  const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => { const low = k[0].toLowerCase() + k.slice(1), t = v[low]; if (t === undefined) throw new Error(`call ${c.id}: no value for ${k}`); return k === low ? t : cap(t); }).replace(/(^|[.?!] )([a-z])/g, (_, a, b) => a + b.toUpperCase());
  const lines = c.lines.map(([t, tell]) => ({ text: fill(t), tell: tell || null })); if (entry.retry && c.truth && c.clue !== 'tutorial') lines[0] = { text: `${PEOPLE[c.who].name === 'Ines' ? 'Exchange. ' : c.who === 'wren' ? 'One. Two. Three. ' : ''}${RETRY_LINE}`, tell: null };
  return { id: c.id, who: c.who, truth: c.truth, clue: c.clue, hum: entry.hum, lines, hard: !!c.hard, ask: { q: c.ask[0], a: fill(c.ask[1]), tell: c.ask[2] || null }, facts: c.facts || [], seal: sealOf[c.clue] || null };
}
/** What a true call writes in the notebook. */
export function clueText(run, clue) {
  const p = run.places, v = run.vars;
  return { clock: `The clock in ${p.clock} should say ${v.hour}.`, bells: `The bells in ${p.bells}: ${v.b1}, ${v.b2}, ${v.b3}.`, ribbon: `The wrong doll in ${p.dolls} wears a ${v.ribbon} ribbon.`, eyes: `The wrong doll in ${p.dolls}: ${v.eyes.replace('Her eyes', 'eyes').replace('are ', '')}` }[clue] || null;
}
/** What the Caller says in its own voice, outside a call. */
export const CALLER_LINES = { stay: 'Stay on the line.', murmur: (last) => ['Still there?', `I liked ${last || 'the hall'} better.`, 'Do not hang up on me.'] };
export const FAREWELL = 'Hollowbrook exchange, closing down. Mind the step, dear.';
export const GUIDE_LINES = { stair: 'The main stair has fallen. Take the servants\' stair, dear, far end of the corridor.', drop: 'It is only a little drop, lamb. Put down the light and jump.', cellar: 'Reeve. Go down, not out. The cellar runs under them all.', boiler: 'Pell. Through the boiler room. The coal stair is behind the boiler.', door: 'One. Two. Three. Hall, then the big door. I will hold the line.' };
/** How far a stolen voice slows when the mask comes off. */
export const MASK_RATE = 0.8;
export const lineTime = (t) => Math.max(1.7, 0.75 + t.length * 0.05);
