export interface Background {
  id: string;
  name: string;
  description: string;
  feature: string;
  featureDescription: string;
  skillProficiencies: string[];
  toolProficiencies: string[];
  languages: number;
  equipment: string[];
  personalityTraits: string[];
  ideals: string[];
  bonds: string[];
  flaws: string[];
}

export const BACKGROUNDS: Background[] = [
  {
    id: "acolyte",
    name: "Acolyte",
    description: "You have spent your life in service of a temple to a specific god or pantheon of gods.",
    feature: "Shelter of the Faithful",
    featureDescription: "As an acolyte, you command the respect of those who share your faith. You and your companions can receive free healing and care at a temple, shrine, or other established presence of your faith.",
    skillProficiencies: ["Insight", "Religion"],
    toolProficiencies: [],
    languages: 2,
    equipment: ["Holy symbol", "Prayer book", "5 sticks of incense", "Vestments", "Common clothes", "15 gp"],
    personalityTraits: [
      "I idolize a particular hero of my faith, and constantly refer to that person's deeds and example.",
      "I can find common ground between the fiercest enemies, empathizing with them.",
      "I see omens in every event and action. The gods try to speak to us, we just need to listen.",
      "Nothing can shake my optimistic attitude."
    ],
    ideals: [
      "Tradition. The ancient traditions of worship and sacrifice must be preserved and upheld. (Lawful)",
      "Charity. I always try to help those in need, no matter what the personal cost. (Good)",
      "Change. We must help bring about the changes the gods are constantly working in the world. (Chaotic)",
      "Power. I hope to one day rise to the top of my faith's religious hierarchy. (Lawful)"
    ],
    bonds: [
      "I would die to recover an ancient relic of my faith that was lost long ago.",
      "I will someday get revenge on the corrupt temple hierarchy who branded me a heretic.",
      "I owe my life to the priest who took me in when my parents died.",
      "Everything I do is for the common people."
    ],
    flaws: [
      "I judge others harshly, and myself even more severely.",
      "I put too much trust in those who wield power within my temple's hierarchy.",
      "My piety sometimes leads me to blindly trust those that profess faith in my god.",
      "I am inflexible in my thinking."
    ]
  },
  {
    id: "charlatan",
    name: "Charlatan",
    description: "You have always had a way with people. You can read their tells, understand their motivations, and manipulate them.",
    feature: "False Identity",
    featureDescription: "You have created a second identity including documentation, established acquaintances, and disguises that allow you to assume that persona.",
    skillProficiencies: ["Deception", "Sleight of Hand"],
    toolProficiencies: ["Disguise kit", "Forgery kit"],
    languages: 0,
    equipment: ["Fine clothes", "Disguise kit", "Con tools", "15 gp"],
    personalityTraits: [
      "I fall in and out of love easily, and am always pursuing someone.",
      "I have a joke for every occasion, especially occasions where humor is inappropriate.",
      "Flattery is my preferred trick for getting what I want.",
      "I'm a born gambler who can't resist taking a risk for a potential payoff."
    ],
    ideals: [
      "Independence. I am a free spirit—no one tells me what to do. (Chaotic)",
      "Fairness. I never target people who can't afford to lose a few coins. (Lawful)",
      "Charity. I distribute the money I acquire to the people who really need it. (Good)",
      "Creativity. I never run the same con twice. (Chaotic)"
    ],
    bonds: [
      "I fleeced the wrong person and must work to ensure this individual never crosses paths with me.",
      "I owe everything to my mentor—a horrible person who's probably rotting in jail.",
      "Somewhere out there, I have a child who doesn't know me. I'm making the world better for them.",
      "I come from a noble family, and one day I'll reclaim my lands from those who stole them."
    ],
    flaws: [
      "I can't resist a pretty face.",
      "I'm always in debt. I spend my ill-gotten gains on decadent luxuries.",
      "I'm convinced that no one could ever fool me the way I fool others.",
      "I hate to admit it and will hate myself for it, but I'll run to save my own skin."
    ]
  },
  {
    id: "criminal",
    name: "Criminal",
    description: "You are an experienced criminal with a history of breaking the law. You have contacts within the criminal underworld.",
    feature: "Criminal Contact",
    featureDescription: "You have a reliable and trustworthy contact who acts as your liaison to a network of other criminals. You know how to get messages to and from your contact.",
    skillProficiencies: ["Deception", "Stealth"],
    toolProficiencies: ["Gaming set", "Thieves' tools"],
    languages: 0,
    equipment: ["Crowbar", "Dark common clothes with hood", "15 gp"],
    personalityTraits: [
      "I always have a plan for what to do when things go wrong.",
      "I am always calm, no matter the situation. I never raise my voice or let my emotions control me.",
      "The first thing I do in a new place is note the locations of everything valuable.",
      "I would rather make a new friend than a new enemy."
    ],
    ideals: [
      "Honor. I don't steal from others in the trade. (Lawful)",
      "Freedom. Chains are meant to be broken, as are those who would forge them. (Chaotic)",
      "Charity. I steal from the wealthy so that I can help people in need. (Good)",
      "Greed. I will do whatever it takes to become wealthy. (Evil)"
    ],
    bonds: [
      "I'm trying to pay off an old debt I owe to a generous benefactor.",
      "My ill-gotten gains go to support my family.",
      "Something important was taken from me, and I aim to steal it back.",
      "I will become the greatest thief that ever lived."
    ],
    flaws: [
      "When I see something valuable, I can't think about anything but how to steal it.",
      "When faced with a choice between money and my friends, I usually choose the money.",
      "If there's a plan, I'll forget it. If I don't forget it, I'll ignore it.",
      "I have a tell that reveals when I'm lying."
    ]
  },
  {
    id: "entertainer",
    name: "Entertainer",
    description: "You thrive in front of an audience. You know how to entrance them, entertain them, and inspire them.",
    feature: "By Popular Demand",
    featureDescription: "You can always find a place to perform in any place that features music or other entertainment. You receive free lodging and food in exchange for performing each night.",
    skillProficiencies: ["Acrobatics", "Performance"],
    toolProficiencies: ["Disguise kit", "Musical instrument"],
    languages: 0,
    equipment: ["Musical instrument", "Favor from an admirer", "Costume", "15 gp"],
    personalityTraits: [
      "I know a story relevant to almost every situation.",
      "Whenever I come to a new place, I collect local rumors and spread gossip.",
      "I'm a hopeless romantic, always searching for that 'special someone.'",
      "Nobody stays angry at me or around me for long, since I can defuse any tension."
    ],
    ideals: [
      "Beauty. When I perform, I make the world better than it was. (Good)",
      "Tradition. The stories, legends, and songs of the past must be remembered. (Lawful)",
      "Creativity. The world is in need of new ideas and bold action. (Chaotic)",
      "Greed. I'm only in it for the money and fame. (Evil)"
    ],
    bonds: [
      "My instrument is my most treasured possession, and it reminds me of someone I love.",
      "Someone stole my precious instrument, and someday I'll get it back.",
      "I want to be famous, whatever it takes.",
      "I idolize a hero of the old tales and measure my deeds against theirs."
    ],
    flaws: [
      "I'll do anything to win fame and renown.",
      "I'm a sucker for a pretty face.",
      "A scandal prevents me from returning home. That kind of trouble follows me around.",
      "I once satirized a noble who still wants my head. It was a mistake I will likely repeat."
    ]
  },
  {
    id: "folk-hero",
    name: "Folk Hero",
    description: "You come from a humble social rank, but you are destined for so much more. The people of your home village regard you as their champion.",
    feature: "Rustic Hospitality",
    featureDescription: "Since you come from the ranks of the common folk, you fit in among them with ease. You can find a place to hide, rest, or recuperate among other commoners.",
    skillProficiencies: ["Animal Handling", "Survival"],
    toolProficiencies: ["Artisan's tools", "Vehicles (land)"],
    languages: 0,
    equipment: ["Artisan's tools", "Shovel", "Iron pot", "Common clothes", "10 gp"],
    personalityTraits: [
      "I judge people by their actions, not their words.",
      "If someone is in trouble, I'm always ready to lend help.",
      "When I set my mind to something, I follow through no matter what gets in my way.",
      "I have a strong sense of fair play and always try to find the most equitable solution."
    ],
    ideals: [
      "Respect. People deserve to be treated with dignity and respect. (Good)",
      "Fairness. No one should get preferential treatment before the law. (Lawful)",
      "Freedom. Tyrants must not be allowed to oppress the people. (Chaotic)",
      "Might. If I become strong, I can take what I want. (Evil)"
    ],
    bonds: [
      "I have a family, but I have no idea where they are.",
      "I worked the land, I love the land, and I will protect the land.",
      "A proud noble once gave me a horrible beating, and I will take my revenge.",
      "My tools are symbols of my past life, and I carry them so I never forget my roots."
    ],
    flaws: [
      "The tyrant who rules my land will stop at nothing to see me killed.",
      "I'm convinced of the significance of my destiny, and blind to my shortcomings.",
      "The people who knew me when I was young know my shameful secret.",
      "I have trouble trusting in my allies."
    ]
  },
  {
    id: "guild-artisan",
    name: "Guild Artisan",
    description: "You are a member of an artisan's guild, skilled in a particular field and closely associated with other artisans.",
    feature: "Guild Membership",
    featureDescription: "As an established and respected member of a guild, you can rely on certain benefits. Your fellow guild members will provide you with lodging and food if necessary.",
    skillProficiencies: ["Insight", "Persuasion"],
    toolProficiencies: ["Artisan's tools"],
    languages: 1,
    equipment: ["Artisan's tools", "Letter of introduction from guild", "Traveler's clothes", "15 gp"],
    personalityTraits: [
      "I believe that anything worth doing is worth doing right.",
      "I'm a snob who looks down on those who can't appreciate fine art.",
      "I always want to know how things work and what makes people tick.",
      "I'm full of witty aphorisms and have a proverb for every occasion."
    ],
    ideals: [
      "Community. It is the duty of all civilized people to strengthen the bonds of community. (Lawful)",
      "Generosity. My talents were given to me so that I could use them to benefit the world. (Good)",
      "Freedom. Everyone should be free to pursue their own livelihood. (Chaotic)",
      "Greed. I'm only in it for the money. (Evil)"
    ],
    bonds: [
      "The workshop where I learned my trade is the most important place in the world to me.",
      "I created a great work for someone, and then found them unworthy of it.",
      "I owe my guild a great debt for forging me into the person I am today.",
      "I pursue wealth to secure someone's love."
    ],
    flaws: [
      "I'll do anything to get my hands on something rare or priceless.",
      "I'm quick to assume that someone is trying to cheat me.",
      "No one must ever learn that I once stole from my guild.",
      "I'm never satisfied with what I have—I always want more."
    ]
  },
  {
    id: "hermit",
    name: "Hermit",
    description: "You lived in seclusion for a formative part of your life. In your time apart from the clamor of society, you found quiet and solitude.",
    feature: "Discovery",
    featureDescription: "The quiet seclusion of your extended hermitage gave you access to a unique and powerful discovery. Work with your DM to determine the nature of this revelation.",
    skillProficiencies: ["Medicine", "Religion"],
    toolProficiencies: ["Herbalism kit"],
    languages: 1,
    equipment: ["Scroll case with notes", "Winter blanket", "Common clothes", "Herbalism kit", "5 gp"],
    personalityTraits: [
      "I've been isolated for so long that I rarely speak, preferring gestures.",
      "I am utterly serene, even in the face of disaster.",
      "The leader of my community had something wise to say on every topic.",
      "I feel tremendous empathy for all who suffer."
    ],
    ideals: [
      "Greater Good. My gifts are meant to be shared with all, not used for my own benefit. (Good)",
      "Logic. Emotions must not cloud our sense of what is right and true. (Lawful)",
      "Free Thinking. Inquiry and curiosity are the pillars of progress. (Chaotic)",
      "Power. Solitude and contemplation are paths toward mystical or magical power. (Evil)"
    ],
    bonds: [
      "Nothing is more important than the other members of my hermitage, order, or association.",
      "I entered seclusion to hide from ones who might still be hunting me.",
      "I'm still seeking the enlightenment I pursued in my seclusion.",
      "I entered seclusion because I loved someone I could not have."
    ],
    flaws: [
      "Now that I've returned to the world, I enjoy its delights a little too much.",
      "I harbor dark, bloodthirsty thoughts that my isolation failed to quell.",
      "I am dogmatic in my thoughts and philosophy.",
      "I let my need to win arguments overshadow friendships and harmony."
    ]
  },
  {
    id: "noble",
    name: "Noble",
    description: "You understand wealth, power, and privilege. You carry a noble title, and your family owns land, collects taxes, and wields significant political influence.",
    feature: "Position of Privilege",
    featureDescription: "Thanks to your noble birth, people are inclined to think the best of you. You are welcome in high society, and people assume you have the right to be wherever you are.",
    skillProficiencies: ["History", "Persuasion"],
    toolProficiencies: ["Gaming set"],
    languages: 1,
    equipment: ["Fine clothes", "Signet ring", "Scroll of pedigree", "25 gp"],
    personalityTraits: [
      "My eloquent flattery makes everyone I talk to feel like the most important person in the world.",
      "The common folk love me for my kindness and generosity.",
      "No one could doubt by looking at my regal bearing that I am a cut above the unwashed masses.",
      "I take great pains to always look my best and follow the latest fashions."
    ],
    ideals: [
      "Respect. Respect is due to me because of my position, but all people deserve respect. (Good)",
      "Responsibility. It is my duty to respect those below me. (Good)",
      "Independence. I must prove that I can handle myself without my family's coddling. (Chaotic)",
      "Power. If I can attain more power, no one will tell me what to do. (Evil)"
    ],
    bonds: [
      "I will face any challenge to win the approval of my family.",
      "My house's alliance with another noble family must be sustained at all costs.",
      "Nothing is more important than the other members of my family.",
      "I am in love with the heir of a family that my family despises."
    ],
    flaws: [
      "I secretly believe that everyone is beneath me.",
      "I hide a truly scandalous secret that could ruin my family forever.",
      "I too often hear veiled insults and threats in every word, and I'm quick to anger.",
      "I have an insatiable desire for carnal pleasures."
    ]
  },
  {
    id: "outlander",
    name: "Outlander",
    description: "You grew up in the wilds, far from civilization and the comforts of town and technology. The wilds are in your blood.",
    feature: "Wanderer",
    featureDescription: "You have an excellent memory for maps and geography, and you can always recall the general layout of terrain. You can find food and fresh water for yourself and up to five others each day.",
    skillProficiencies: ["Athletics", "Survival"],
    toolProficiencies: ["Musical instrument"],
    languages: 1,
    equipment: ["Staff", "Hunting trap", "Trophy from animal", "Traveler's clothes", "10 gp"],
    personalityTraits: [
      "I'm driven by a wanderlust that led me away from home.",
      "I watch over my friends as if they were a litter of newborn pups.",
      "I once ran twenty-five miles without stopping to warn my clan of an approaching orc horde.",
      "I have a lesson for every situation, drawn from observing nature."
    ],
    ideals: [
      "Change. Life is like the seasons, in constant change, and we must change with it. (Chaotic)",
      "Greater Good. It is each person's responsibility to make the most happiness for the whole tribe. (Good)",
      "Honor. If I dishonor myself, I dishonor my whole clan. (Lawful)",
      "Might. The strongest are meant to rule. (Evil)"
    ],
    bonds: [
      "My family, clan, or tribe is the most important thing in my life, even when they are far from me.",
      "An injury to the unspoiled wilderness of my home is an injury to me.",
      "I will bring terrible wrath down on the evildoers who destroyed my homeland.",
      "I am the last of my tribe, and it is up to me to ensure their names are legend."
    ],
    flaws: [
      "I am too enamored of ale, wine, and other intoxicants.",
      "There's no room for caution in a life lived to the fullest.",
      "I remember every insult I've received and nurse a silent resentment toward anyone who's wronged me.",
      "I am slow to trust members of other races, tribes, and societies."
    ]
  },
  {
    id: "sage",
    name: "Sage",
    description: "You spent years learning the lore of the multiverse. You scoured manuscripts, studied scrolls, and listened to the greatest experts.",
    feature: "Researcher",
    featureDescription: "When you attempt to learn or recall a piece of lore, if you do not know that information, you often know where and from whom you can obtain it.",
    skillProficiencies: ["Arcana", "History"],
    toolProficiencies: [],
    languages: 2,
    equipment: ["Bottle of ink", "Quill", "Small knife", "Letter from dead colleague", "Common clothes", "10 gp"],
    personalityTraits: [
      "I use polysyllabic words that convey the impression of great erudition.",
      "I've read every book in the world's greatest libraries—or I like to boast that I have.",
      "I'm used to helping out those who aren't as smart as I am.",
      "There's nothing I like more than a good mystery."
    ],
    ideals: [
      "Knowledge. The path to power and self-improvement is through knowledge. (Neutral)",
      "Beauty. What is beautiful points us beyond itself toward what is true. (Good)",
      "Logic. Emotions must not cloud our logical thinking. (Lawful)",
      "No Limits. Nothing should fetter the infinite possibility inherent in all existence. (Chaotic)"
    ],
    bonds: [
      "It is my duty to protect my students.",
      "I have an ancient text that holds terrible secrets that must not fall into the wrong hands.",
      "I work to preserve a library, university, or monastery.",
      "My life's work is a series of tomes related to a specific field of lore."
    ],
    flaws: [
      "I am easily distracted by the promise of information.",
      "Most people scream and run when they see a demon. I stop and take notes.",
      "Unlocking an ancient mystery is worth the price of a civilization.",
      "I speak without really thinking through my words, invariably insulting others."
    ]
  },
  {
    id: "sailor",
    name: "Sailor",
    description: "You sailed on a seagoing vessel for years. In that time, you faced mighty storms, monsters of the deep, and those who sought to sink your craft.",
    feature: "Ship's Passage",
    featureDescription: "When you need to, you can secure free passage on a sailing ship for yourself and your companions. In return, you and your companions are expected to assist the crew.",
    skillProficiencies: ["Athletics", "Perception"],
    toolProficiencies: ["Navigator's tools", "Vehicles (water)"],
    languages: 0,
    equipment: ["Belaying pin (club)", "50 feet silk rope", "Lucky charm", "Common clothes", "10 gp"],
    personalityTraits: [
      "My friends know they can rely on me, no matter what.",
      "I work hard so that I can play hard when the work is done.",
      "I enjoy sailing into new ports and making new friends over a flagon of ale.",
      "I stretch the truth for the sake of a good story."
    ],
    ideals: [
      "Respect. The thing that keeps a ship together is mutual respect. (Good)",
      "Fairness. We all do the work, so we all share in the rewards. (Lawful)",
      "Freedom. The sea is freedom—freedom to go anywhere and do anything. (Chaotic)",
      "Mastery. I'm a predator, and the other ships are my prey. (Evil)"
    ],
    bonds: [
      "I'm loyal to my captain first, everything else second.",
      "The ship is most important—crewmates and captains come and go.",
      "I'll always remember my first ship.",
      "In a harbor town, I have a paramour whose eyes nearly stole me from the sea."
    ],
    flaws: [
      "I follow orders, even if I think they're wrong.",
      "I'll say anything to avoid having to do extra work.",
      "Once someone questions my courage, I never back down.",
      "Once I start drinking, it's hard for me to stop."
    ]
  },
  {
    id: "soldier",
    name: "Soldier",
    description: "War has been your life for as long as you care to remember. You trained as a youth, studied the use of weapons and armor, and learned basic survival techniques.",
    feature: "Military Rank",
    featureDescription: "You have a military rank from your career as a soldier. Soldiers loyal to your former military organization still recognize your authority and influence.",
    skillProficiencies: ["Athletics", "Intimidation"],
    toolProficiencies: ["Gaming set", "Vehicles (land)"],
    languages: 0,
    equipment: ["Insignia of rank", "Trophy from fallen enemy", "Gaming set", "Common clothes", "10 gp"],
    personalityTraits: [
      "I'm always polite and respectful.",
      "I'm haunted by memories of war. I can't get the images of violence out of my mind.",
      "I've lost too many friends, and I'm slow to make new ones.",
      "I'm full of inspiring and cautionary tales from my military experience."
    ],
    ideals: [
      "Greater Good. Our lot is to lay down our lives in defense of others. (Good)",
      "Responsibility. I do what I must and obey just authority. (Lawful)",
      "Independence. When people follow orders blindly, they embrace a kind of tyranny. (Chaotic)",
      "Might. In life as in war, the stronger force wins. (Evil)"
    ],
    bonds: [
      "I would still lay down my life for the people I served with.",
      "Someone saved my life on the battlefield. To this day, I will never leave a friend behind.",
      "My honor is my life.",
      "I'll never forget the crushing defeat my company suffered."
    ],
    flaws: [
      "The monstrous enemy we faced in battle still leaves me quivering with fear.",
      "I have little respect for anyone who is not a proven warrior.",
      "I made a terrible mistake in battle that cost many lives—and I would do anything to keep that secret.",
      "My hatred of my enemies is blind and unreasoning."
    ]
  },
  {
    id: "urchin",
    name: "Urchin",
    description: "You grew up on the streets alone, orphaned, and poor. You had no one to watch over you or to provide for you.",
    feature: "City Secrets",
    featureDescription: "You know the secret patterns and flow to cities and can find passages through the urban sprawl that others would miss. When not in combat, you can travel between any two locations twice as fast.",
    skillProficiencies: ["Sleight of Hand", "Stealth"],
    toolProficiencies: ["Disguise kit", "Thieves' tools"],
    languages: 0,
    equipment: ["Small knife", "Map of home city", "Pet mouse", "Token of parents", "Common clothes", "10 gp"],
    personalityTraits: [
      "I hide scraps of food and trinkets away in my pockets.",
      "I ask a lot of questions.",
      "I like to squeeze into small places where no one else can get to me.",
      "I sleep with my back to a wall or tree, with everything I own wrapped in a bundle."
    ],
    ideals: [
      "Respect. All people, rich or poor, deserve respect. (Good)",
      "Community. We have to take care of each other, because no one else is going to. (Lawful)",
      "Change. The low are lifted up, and the high and mighty are brought down. (Chaotic)",
      "Retribution. The rich need to be shown what life and death are like in the gutters. (Evil)"
    ],
    bonds: [
      "My town or city is my home, and I'll fight to defend it.",
      "I sponsor an orphanage to keep others from enduring what I was forced to endure.",
      "I owe my survival to another urchin who taught me to live on the streets.",
      "I owe a debt I can never repay to the person who took pity on me."
    ],
    flaws: [
      "If I'm outnumbered, I will run away from a fight.",
      "Gold seems like a lot of money to me, and I'll do just about anything for more of it.",
      "I will never fully trust anyone other than myself.",
      "I'd rather kill someone in their sleep than fight fair."
    ]
  }
];

export function getBackgroundById(id: string): Background | null {
  return BACKGROUNDS.find(b => b.id === id) || null;
}

export function getBackgroundByName(name: string): Background | null {
  return BACKGROUNDS.find(b => b.name.toLowerCase() === name.toLowerCase()) || null;
}

export function getAllBackgrounds(): Background[] {
  return BACKGROUNDS;
}