import type { QueueItem } from "./types";

// A few short, varied texts so the demo can be tried without bringing documents
const SAMPLES: [string, string][] = [
  [
    "Honeybee waggle dance",
    "When a honeybee finds a good patch of flowers, she returns to the hive and performs a waggle dance. The angle of her run, measured from straight up on the vertical comb, tells her sisters the direction of the food relative to the sun, and the length of the waggle tells them how far away it is. Karl von Frisch decoded this language and shared the 1973 Nobel Prize for it.",
  ],
  [
    "The Eiffel Tower grows in summer",
    "The Eiffel Tower was completed in 1889 for the Exposition Universelle in Paris and stands about 330 metres tall. Because it is made of wrought iron, it expands in the heat: on a hot summer day the tower can grow by up to 15 centimetres, and the top leans slightly away from the sun.",
  ],
  [
    "Where Python got its name",
    "Python is a programming language created by Guido van Rossum and first released in 1991. Its name comes from the British comedy group Monty Python, not from the snake. Python 3, a version that broke compatibility to clean up the language, arrived in 2008.",
  ],
  [
    "The deepest place on Earth",
    "The Challenger Deep, at the southern end of the Mariana Trench in the Pacific Ocean, is nearly 11,000 metres below the surface. Jacques Piccard and Don Walsh first reached it in 1960 aboard the bathyscaphe Trieste, and the filmmaker James Cameron made the first solo dive there in 2012.",
  ],
  [
    "The legend of coffee",
    "A popular legend says coffee was discovered in Ethiopia by a goat herder named Kaldi, who noticed his goats became unusually lively after eating the red berries of a certain shrub. By the fifteenth century coffee was being grown in Yemen, where Sufi monks drank it to stay awake during night prayers.",
  ],
  [
    "What makes the northern lights",
    "Auroras appear when charged particles carried by the solar wind are guided by Earth's magnetic field towards the poles and collide with gases in the upper atmosphere. Oxygen glows green or, higher up, red, while nitrogen gives off blue and purple light.",
  ],
  [
    "Octopus anatomy",
    "An octopus has three hearts: two pump blood through the gills and one pumps it around the rest of the body. Its blood is blue because it carries oxygen with a copper-based protein called hemocyanin. About two thirds of an octopus's neurons are in its arms, which can taste and react on their own.",
  ],
  [
    "The first transatlantic telegraph",
    "The first telegraph cable across the Atlantic Ocean was completed in 1858, and Queen Victoria used it to send a message to President James Buchanan. The cable failed after about three weeks. A lasting connection was only made in 1866, when the giant steamship Great Eastern laid a stronger cable.",
  ],
  // Documents that share words with the questions below without answering them, so the
  // pipelines can be told apart: keyword search falls for shared words, dense retrieval for
  // shared topics, and the ranker reads query and document together.
  [
    "Hearts, the card game",
    "Hearts is a trick-taking card game for four players. Every heart you win counts as one penalty point, and the queen of spades counts thirteen, so the goal is to avoid taking hearts at all, unless you can take every one of them and shoot the moon.",
  ],
  [
    "The blue whale",
    "The blue whale is the largest animal that has ever lived. Its heart alone weighs about as much as a small car, and its blood vessels are wide enough for a child to crawl through. Despite its size, it feeds almost entirely on tiny krill.",
  ],
  [
    "Ball python care",
    "The ball python is a popular pet snake from West and Central Africa. When it feels threatened it curls into a tight ball with its head tucked inside. It needs a warm enclosure and eats a mouse or rat every week or two.",
  ],
  [
    "Summer in Paris",
    "Every summer the city of Paris turns the banks of the Seine into a beach, with sand, deck chairs and palm trees. Many Parisians leave the city in August, and the tower and the museums fill up with tourists instead.",
  ],
  [
    "Monty Python's Flying Circus",
    "Monty Python's Flying Circus was a British sketch comedy show that first aired on the BBC in 1969. Its six members wrote and performed absurd sketches, and they later made films such as Monty Python and the Holy Grail.",
  ],
  [
    "Deep-sea fishing",
    "Deep-sea fishing boats head far out into the ocean to catch large fish such as tuna, marlin and swordfish. Crews may spend days at sea, and the deepest lines reach a few hundred metres below the surface.",
  ],
];

// Each one shows a difference between the pipelines (measured on these documents, top 3):
// keyword search misses the first three, dense retrieval misses the fourth and the ranker fixes it,
// keyword search wins the fifth, and the blue whale fools dense retrieval in the last one.
export const SAMPLE_QUERIES = [
  "Who went to the bottom of the sea first?",
  "deepest point in the ocean",
  "What colour is oxygen in the sky?",
  "Which comedy group gave its name to software?",
  "What happens to iron when it gets hot?",
  "Which animal has blue blood?",
];

export function sampleDocuments(): QueueItem[] {
  return SAMPLES.map(([label, text], i) => ({
    key: `sample-${i}-${crypto.randomUUID()}`,
    source: "sample",
    label,
    text,
  }));
}
