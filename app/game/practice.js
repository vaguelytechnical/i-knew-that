// The practice question: played like any other, but nobody scores.

// Warm-up questions for "Practice question first" (no points) - easy enough for anyone
const PRACTICE = [
  ['What colour is a banana?', 'Yellow', 'Blue', 'Purple', 'Black'],
  ['How many legs does a dog have?', 'Four', 'Two', 'Six', 'Eight'],
  ['Which animal says "moo"?', 'Cow', 'Cat', 'Duck', 'Lion'],
  ['What do bees make?', 'Honey', 'Milk', 'Bread', 'Cheese'],
  ['Which of these is a fruit?', 'Apple', 'Carrot', 'Potato', 'Onion'],
  ['How many sides does a triangle have?', 'Three', 'Four', 'Five', 'Six'],
  ['What is frozen water called?', 'Ice', 'Steam', 'Sand', 'Glass'],
  ['Which of these is the biggest?', 'Elephant', 'Mouse', 'Rabbit', 'Cat'],
  ['What colour is grass?', 'Green', 'Red', 'Pink', 'Orange'],
  ['Which of these can fly?', 'Bird', 'Fish', 'Snail', 'Worm'],
];

// These are Game methods: quiz.js adds them to the Game.
class Practice {
  // ---- practice question: played like any other, but nobody scores ----
  practiceQuestion() {
    const [q, ...answers] = PRACTICE[Math.floor(Math.random() * PRACTICE.length)];
    const order = answers.map((a, i) => ({ a, right: i === 0 })).sort(() => Math.random() - 0.5);
    this.practice = { q, answers: order.map(x => x.a), correct: order.findIndex(x => x.right), category: 'Practice', fact: null, media: null };
    for (const p of this.players) this.clearAnswer(p);
    this.phase = 'question';
    this.revealed = this.settings.stepReveal ? 0 : this.practice.answers.length;
    this.timer = null; this.cq = null; this.paused = null;
    this.clipPlays = 0; this.clipState = null;
    this.note('Practice question on screen (no points).');
    this.changed();
  }
}

module.exports = Practice;
