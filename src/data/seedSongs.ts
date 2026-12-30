import type { Playlist, Song } from '../types';

const now = Date.now();

export const SEED_SONGS: Song[] = [
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    artist: 'John Newton (Traditional)',
    originalKey: 'G',
    createdAt: now - 6 * 86400000,
    updatedAt: now - 6 * 86400000,
    content: `[Intro]
[G]  [G/B]  [C]  [G]  [D]  [G]

[Verse 1]
[G]Amazing grace, how [C]sweet the [G]sound,
That [G]saved a wretch like [D]me!
I [G]once was lost, but [C]now am [G]found,
Was [Em]blind, but [D]now I [G]see.

[Verse 2]
'Twas [G]grace that taught my [C]heart to [G]fear,
And [G]grace my fears re[D]lieved;
How [G]precious did that [C]grace ap[G]pear,
The [Em]hour I [D]first be[G]lieved!

[Hook]
[C]My chains are gone, I've [G]been set free,
My [C]God, my Savior has [D]ransomed me,
And [G]like a flood His [C]mercy [G]reigns,
Un[Em]ending love, a[D]mazing [G]grace.

[Verse 3]
When [G]we've been there ten [C]thousand [G]years,
Bright [G]shining as the [D]sun,
We've [G]no less days to [C]sing God's [G]praise,
Than [Em]when we [D]first be[G]gun.

[Outro]
[G]  [C]  [G/B]  [D]  [G]`,
  },
  {
    id: 'house-of-the-rising-sun',
    title: 'House of the Rising Sun',
    artist: 'Traditional Folk',
    originalKey: 'Am',
    createdAt: now - 5 * 86400000,
    updatedAt: now - 5 * 86400000,
    content: `[Intro]
[Am]  [C]  [D]  [F]  [Am]  [E7]  [Am]  [E7]

[Verse 1]
There [Am]is a [C]house in [D]New Or[F]leans,
They [Am]call the [C]Rising [E7]Sun,
And it's [Am]been the [C]ruin of [D]many a poor [F]boy,
And [Am]God, I [E7]know I'm [Am]one.

[Verse 2]
My [Am]mother [C]was a [D]tailor [F]fine,
She [Am]sewed my [C]new blue [E7]jeans,
My [Am]father [C]was a [D]gamblin' [F]man,
Down [Am]in New [E7]Or[Am]leans.

[Bridge]
[Am]Oh mother, [C]tell your [D]children [F]now,
Not to [Am]do what [C]I have [E7]done,
Spend your [Am]lives in [C]sin and [D]miser[F]y,
In the [Am]House of the [E7]Rising [Am]Sun.

[Outro]
[Am]  [C]  [D]  [F]  [Am]  [E7]  [Am]`,
  },
  {
    id: 'scarborough-fair',
    title: 'Scarborough Fair',
    artist: 'English Traditional',
    originalKey: 'Dm',
    createdAt: now - 4 * 86400000,
    updatedAt: now - 4 * 86400000,
    content: `[Intro]
[Dm]  [C]  [Dm]  [F]  [C]  [Dm]

[Verse 1]
Are you [Dm]going to Scar[C]borough [Dm]Fair?
Parsley, [F]sage, rose[Dm]mary and [G]thyme,
Re[F]member [C]me to [Dm]one who lives there,
She [C]once was a [Dm]true love of [C]mine.[Dm]

[Verse 2]
Tell her to [Dm]make me a [C]cambric [Dm]shirt,
Parsley, [F]sage, rose[Dm]mary and [G]thyme,
Without no [F]seams nor [C]needle [Dm]work,
Then [C]she'll be a [Dm]true love of [C]mine.[Dm]

[Verse 3]
Tell her to [Dm]find me an [C]acre of [Dm]land,
Parsley, [F]sage, rose[Dm]mary and [G]thyme,
Between the [F]salt water [C]and the sea [Dm]strand,
Then [C]she'll be a [Dm]true love of [C]mine.[Dm]

[Outro]
[Dm]  [C]  [G]  [Dm]`,
  },
  {
    id: 'danny-boy',
    title: 'Danny Boy',
    artist: 'Frederic Weatherly (Irish Air)',
    originalKey: 'F',
    createdAt: now - 3 * 86400000,
    updatedAt: now - 3 * 86400000,
    content: `[Intro]
[F]  [Bb]  [C7]  [F]

[Verse 1]
Oh Danny [F]boy, the pipes, the [F7]pipes are [Bb]calling,
From glen to [F]glen, and down the [Dm]mountain [C7]side.
The summer's [F]gone, and all the [F7]roses [Bb]falling,
'Tis you, 'tis [F]you must [C7]go and I must [F]bide.

[Hook]
But come ye [Dm]back when [Bb]summer's [C]in the [F]meadow,
Or when the [Dm]valley's [Bb]hushed and white with [C7]snow.
'Tis I'll be [F]here in [Bb]sunshine [C7]or in [F]shadow,
Oh Danny [Dm]boy, oh Danny [Gm]boy, I [C7]love you [F]so.

[Verse 2]
And if you [F]come, when all the [F7]flowers are [Bb]dying,
And I am [F]dead, as dead I [Dm]well may [C7]be,
You'll come and [F]find the place where [F7]I am [Bb]lying,
And kneel and [F]say an [C7]Ave there for [F]me.

[Outro]
[F]  [Bb/F]  [F]  [C7]  [F]`,
  },
  {
    id: 'midnight-acoustic-road',
    title: 'Midnight Acoustic Road',
    artist: 'Cordweb Original',
    originalKey: 'E',
    createdAt: now - 2 * 86400000,
    updatedAt: now - 2 * 86400000,
    content: `[Intro]
[E]  [B/D#]  [C#m7]  [Aadd9]

[Verse 1]
[E]Streetlights flicker on the [B/D#]avenue rain,
[C#m7]Pack up the case and we'll [Aadd9]chase the last train.
[E]Coffee on the dashboard, [B/D#]maps folded wide,
[C#m7]Humming old melodies [Aadd9]side by side.

[Hook]
[Aadd9]Roll down the window, let the [E]cool air in,
[B]Every quiet corner feels like [C#m7]starting again.
[Aadd9]No need to hurry when the [E]highway is gold,
[B]Chasing every chord before the [Aadd9]night grows [E]cold.

[Bridge]
[F#m7]Capo on the second fret, [E/G#]sing a little low,
[Aadd9]Half the best stories start with [B]nowhere to go.
[F#m7]Hold that final cadence, let the [E/G#]open strings ring,
[Aadd9]Morning will arrive with the [B]songs that we sing.

[Outro]
[E]  [B/D#]  [C#m7]  [Aadd9]  [E]`,
  },
  {
    id: 'campfire-horizon',
    title: 'Campfire Horizon',
    artist: 'Cordweb Original',
    originalKey: 'C',
    createdAt: now - 1 * 86400000,
    updatedAt: now - 1 * 86400000,
    content: `[Intro]
[C]  [G/B]  [Am7]  [Fmaj7]

[Verse 1]
[C]Sparks climb higher past the [G/B]tall pine trees,
[Am7]Laughter carries easy on the [Fmaj7]evening breeze.
[C]Pass that old guitar when the [G/B]embers glow,
[Am7]Play those four chords that we [Fmaj7]always know.

[Hook]
[F]Sing it out loud till the [C]stars lean near,
[G]Every voice blends when the [Am7]sky is clear.
[F]Hold the chorus long, let the [C]rhythm sway,
[G]We'll keep this fire burning till the [F]break of [C]day.

[Verse 2]
[C]Paper cups ringing in a [G/B]steady beat,
[Am7]Shadows dancing softly round our [Fmaj7]dusty feet.
[C]If the key feels high we can [G/B]drop it down,
[Am7]Best kind of music that we [Fmaj7]ever found.

[Hook]
[F]Sing it out loud till the [C]stars lean near,
[G]Every voice blends when the [Am7]sky is clear.
[F]Hold the chorus long, let the [C]rhythm sway,
[G]We'll keep this fire burning till the [F]break of [C]day.

[Outro]
[C]  [Fmaj7]  [G]  [C]`,
  },
];

export const SEED_PLAYLIST: Playlist = {
  id: 'weekend-campfire-set',
  name: 'Weekend Campfire Set',
  description: 'Easy acoustic favorites ready to play around the fire — keys tuned for comfortable sing-along.',
  ownerId: 'demo-admin',
  ownerName: 'Demo Admin',
  isPublic: true,
  items: [
    { songId: 'amazing-grace', transposeSteps: -2, note: 'Drop to F for lower voices' },
    { songId: 'campfire-horizon', transposeSteps: 0, note: 'Standard C — capo 2 optional' },
    { songId: 'house-of-the-rising-sun', transposeSteps: 0, note: 'Slow 6/8 picking' },
    { songId: 'midnight-acoustic-road', transposeSteps: 0, note: 'Upbeat closer' },
  ],
  createdAt: now - 86400000,
  updatedAt: now - 3600000,
};
