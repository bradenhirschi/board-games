"use client";

import { useEffect } from "react";
import { STANDARDS, TAGS } from "@/games/tiny-red-planet/lib/cards";
import { CityIcon, CreditIcon, CubeIcon, TAG_LABEL, TAG_RING, TagIcon, TokenIcon } from "./Icons";

/**
 * The owner's rulebook (`reference/rules.pdf`), rebuilt as a page so it reads well on a phone. The text
 * follows the rulebook, with "Cube" where it says "Tile" (the app's word). The card diagram is cropped from
 * the rulebook's page 9. Keep this in step with the PDF when the owner sends a new draft.
 */
export default function Rules({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="trp-rules" role="dialog" aria-modal="true" aria-label="Rules">
      <header className="trp-rules-bar">
        <h1 className="trp-top-title">Rules</h1>
        <button type="button" className="trp-btn" onClick={onClose}>
          Back to game
        </button>
      </header>
      <article className="trp-rules-body">
        <h1 className="trp-rules-title">
          Tiny Red
          <br />
          Planet
        </h1>
        <p>
          <i>
            Tiny Red Planet is a 1- to 2-player game set in the distant future where mankind has mastered the technology
            needed to turn lifeless-neighbor Mars into a thriving destination for humanity.
          </i>
        </p>

        <nav className="trp-rules-toc" aria-label="Contents">
          {[
            ["setup", "Setup"],
            ["parameters", "Parameters"],
            ["map", "Map"],
            ["projects", "Project Cards"],
            ["standard", "Standard Projects"],
            ["tokens", "Resource Tokens"],
            ["generations", "Generations"],
            ["scoring", "End Game Scoring"],
            ["optional", "Optional Setup"],
            ["solitaire", "Solitaire Play"],
            ["expansion", "Corporations, Awards, Milestones"],
          ].map(([id, label]) => (
            <a key={id} href={`#rules-${id}`}>
              {label}
            </a>
          ))}
        </nav>

        <h3>Components</h3>
        <ol>
          <li>Project Cards ×14</li>
          <li>Map Cards ×3</li>
          <li>Credits ×10</li>
          <li>Player Tokens: White ×3, Black ×3 (2 City Tokens and 1 Special Project Token)</li>
          <li>Parameter Cubes: Heat (Red) ×11, Greenery (Green) ×7, Water (Blue) ×4</li>
          <li>Resource Tokens: Nature ×2, Production ×1, Science ×1</li>
        </ol>

        <p>
          <b>Objective:</b> Each player is attempting to terraform Mars by completing projects that fulfill one or more
          of Mars&apos; parameters for sustaining life; those being: Heat, Oxygen (provided by Greenery), and Water. The
          player that is able to complete more projects towards this goal, while building cities on prime Martian real
          estate, will be the winner.
        </p>
        <p>
          <b>Game Flow:</b> The game takes place over several rounds, known as <b>Generations</b>, in which players will
          alternate taking turns. First the players will draft Project Cards which describe Projects that they have
          access to. Then, on a player&apos;s turn, they can complete one of their own Project Cards, one of the
          Standard Projects, or pass. When both players have passed, the Generation is over and players collect income
          to begin the next Generation.
        </p>
        <p>
          <b>End Game:</b> The three parameters: Heat, Greenery, and Water are represented by Red, Green, and Blue
          Cubes, respectively. The players will acquire or place these Cubes by completing Projects and Standard
          Projects. When the supply of at least 2 of the 3 types have been exhausted <b>OR</b> there are no unoccupied
          hexes on the map, that Generation will be the final Generation of the game. Once that Generation is over, the
          players will count their scores. Highest score wins.
        </p>

        <h2 id="rules-setup">Setup</h2>
        <ol>
          <li>Players decide which Mars Map they want to use and set it up in the center of the table.</li>
          <li>
            Players will randomly determine who will be the White player and who will be the Black player. The White
            player starts the game and will be first in the odd Generations (rounds 1, 3, 5…) and the Black player will
            be first in the even Generations (rounds 2, 4, 6…). Each player takes the 3 Player Tokens that match the
            color they are playing.
          </li>
          <li>Each player takes 5 Credits.</li>
          <li>
            The 3 types of Parameter Cubes (Red, Green, and Blue) are placed off to the side of the Map to create a
            supply.
          </li>
          <li>
            The 4 Resource Tokens (Nature ×2, Production, and Science) are placed off to the side of the Map to create a
            supply. <TokenIcon tag="nature" size={18} />
            <TokenIcon tag="nature" size={18} />
            <TokenIcon tag="production" size={18} />
            <TokenIcon tag="science" size={18} />
          </li>
          <li>
            Take the 14 Project cards and shuffle them. Place them at the side of the board to create a Draw Deck, with
            room for a discard pile next to it.{" "}
            <i>(Reshuffle discard pile to create new deck as needed during game.)</i>
          </li>
          <li>
            The White player draws and flips the first Project card face-up and determines which end will face them and
            which will face the Black player. The Black player draws and flips the second Project card face-up and
            determines which end will face them and which will face the White player. Finally, the White player draws
            and flips the third Project card face-up and determines which end will face them and which will face the
            Black player.
          </li>
          <li>
            The Black player places one of their Black City Tokens in any hex not reserved for water. This is the
            starting location of their first city. The White player then places one of their White City Tokens in any
            hex not reserved for water <i>and not adjacent to the hex occupied by the Black player&apos;s city</i>. This
            is the starting location of their first city.
          </li>
        </ol>

        <h2 id="rules-parameters">Parameters</h2>
        <p>
          The three Parameters, Heat, Greenery, and Water are how you terraform Mars. They are represented by Red,
          Green, and Blue Cubes, respectively. They are acquired by activating Card Projects and Standard Projects.{" "}
          <b>
            <i>
              When at least 2 out of the 3 Parameter Cube types have been exhausted from the supply, the end of game has
              been triggered and that will be the final Generation.
            </i>
          </b>
        </p>
        <p className="trp-rules-icon-para">
          <CubeIcon cube="heat" size={30} />
          <span>
            <b>Heat:</b> When a player gains a Heat Cube, they take a Red Cube from the supply and add it to their own
            personal supply. Each Heat Cube in a player&apos;s personal supply is worth 1 victory point at the end of
            the game. A Heat Cube on the map is worth −1 point to any city adjacent to that Heat Hex.
          </span>
        </p>
        <p className="trp-rules-icon-para">
          <CubeIcon cube="greenery" size={30} />
          <span>
            <b>Greenery:</b> When placing a Greenery Cube, take a Green Cube from the supply and add it to an unoccupied
            land hex on the map (one not reserved for water). Each Greenery Cube adjacent to a city scores that
            city&apos;s owner 1 victory point — plus 1 <i>additional</i> VP if it is adjacent to only that player&apos;s
            city during end game scoring.
          </span>
        </p>
        <p className="trp-rules-icon-para">
          <CubeIcon cube="water" size={30} />
          <span>
            <b>Water:</b> When placing a Water Cube, take a Blue Cube from the supply and add it to an unoccupied Water
            Hex on the map. A hex that is reserved for water has a light blue background. When placing a Water Cube, if
            the hex has a Resource Token icon on it, gain a matching Resource Token from the supply, if available.{" "}
            <b>
              In addition, if the Water Cube is placed adjacent to any other Water Cubes, the player who placed it gains
              1 Credit for each adjacent Water Cube.
            </b>{" "}
            During the Income Phase of a Generation, a Water Cube adds 1 to the income of each adjacent city. Each Water
            Cube that is adjacent to only one of the two players is worth 1 victory point to that player at the end of
            the game.
          </span>
        </p>

        <h2 id="rules-map">Map</h2>
        <p>
          Each map of Mars is made up of 19 hexes. 14 of those hexes can have Greenery Cubes or City Tokens placed on
          them, and 5 blue-tinted hexes are reserved for Water Cubes.
        </p>
        <p className="trp-rules-icon-para">
          <HexSwatch ring={TAG_RING.production}>
            <TagIcon tag="production" size={18} />
          </HexSwatch>
          <span>
            <b>Bonus Hex:</b> A Bonus Hex has a Tag in the center and a thick border matching the color of the Tag. If a
            player has a city in a Bonus Hex, it counts as having one of that Tag for as long as their city is on that
            Bonus Hex. There are 5 Bonus Hexes.
          </span>
        </p>
        <p className="trp-rules-icon-para">
          <HexSwatch />
          <span>
            <b>Empty Hex:</b> There are 9 Empty Hexes that offer no additional benefit.
          </span>
        </p>
        <p className="trp-rules-icon-para">
          <HexSwatch water>
            <TagIcon tag="science" size={18} />
          </HexSwatch>
          <span>
            <b>Water Hex:</b> A Water Hex has a light blue background. If a player places a Parameter Cube in a Water
            Hex containing a Resource Token icon, they immediately gain that token to their supply.
          </span>
        </p>

        <h2 id="rules-projects">Project Cards</h2>
        <p>
          On a player&apos;s turn, if they meet all the requirements of one of their Project cards (the projects facing
          that player), they can activate that Project in order to perform that card&apos;s ability. These abilities
          usually allow the player to gain a Heat Cube or place a Greenery or Water Cube on the Map. The effective use
          of Project cards will help win the game. A player can only activate each of their Project cards once per
          Generation. Remember you&apos;ve used it by marking it with your blank Player Token.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="trp-rules-figure"
          src="/tiny-red-planet/rules-card.webp"
          alt="A Project card with its parts numbered 1 to 6"
          width={240}
          height={334}
        />
        <ol>
          <li>
            <b>Project Name</b>
          </li>
          <li>
            <b>Cost in Credits:</b> If the Cost has an * after the number, the cost can be reduced by an effect of the
            Project. When paying for a Project, the player must place 1 Credit on the Project card to show they have
            used that Project this Generation. Additional Credits used to pay the cost are returned to the supply.
            <br />
            If a player gains Credits during an Action Phase, they are not allowed to take any Credits that have been
            placed on Project cards.
          </li>
          <li>
            <b>Requirements:</b> Beside the credit cost, each Project requires that you have access to a certain
            quantity and type of Tag. The Tags can come from any combination of: your Project Cards (see #6), your
            cities on bonus hexes, and from spending (discarding) Resource Tokens.
            <br />
            In addition to the Tags, some Projects also require a certain number of Parameter Cubes. The Heat
            requirement refers to the <b>combined</b> amount of both players&apos; personal supplies of Heat Cubes{" "}
            <i>plus</i> any Heat Cubes on the map. The Greenery or Water Cube requirement refers to Green/Blue Cubes on
            the Map.
          </li>
          <li>
            <b>Effect Icons:</b> The ability of the project is depicted here for quick reference. Also, the background
            color of the card indicates which of the three parameters the project will help complete. Red/Heat,
            Green/Greenery, and Blue/Water. There is also Grey; this type will not complete parameters, but will offer
            some other ability.
          </li>
          <li>
            <b>Effect:</b> The ability of the Project card is described in words to correspond with the Effect Icons. If
            there are no available Parameter Cubes that match the corresponding Project, that Project cannot be
            activated.
            <br />
            <b>IMPORTANT:</b> The text of a Project card supersedes this rulebook.
          </li>
          <li>
            <b>Tags:</b> Each Project card immediately offers 2 Tags on the side facing you that can be used to meet the
            requirements of any of your Project cards, or of a Standard Project. You do not have to complete the Project
            to gain the Tags the Project provides, this is automatic and you have them as soon as the cards are chosen
            at the beginning of each Generation.
          </li>
        </ol>
        <p>The 5 Tag types are:</p>
        <ul className="trp-rules-legend">
          {TAGS.map((t) => (
            <li key={t}>
              <TagIcon tag={t} size={30} />
              {TAG_LABEL[t]}
            </li>
          ))}
        </ul>

        <h2 id="rules-standard">Standard Projects</h2>
        <p>
          Once per Generation, each player may complete one of the five Standard Projects shown on the Map card if its
          requirements are met. When you activate a Standard Project, place your blank Player Token on the Standard
          Project spot as a reminder that <i>another</i> one cannot be activated this Generation. Most of the Standard
          Projects have a cost and Tag requirement similar to Project cards.
        </p>
        <ul className="trp-rules-standards">
          {STANDARDS.map((sp) => (
            <li key={sp.id}>
              <span className="trp-reqs">
                {sp.cost > 0 && <CreditIcon n={sp.cost} size={26} />}
                {sp.needs.map((t, i) => (
                  <TagIcon key={i} tag={t} size={22} />
                ))}
              </span>
              <span>{sp.id === "credit" ? "Gain 1 Credit (no cost)" : `${sp.name} (costs ${sp.cost})`}</span>
            </li>
          ))}
        </ul>
        <ol>
          <li>
            <b>Sell Patent:</b> Gain 1 Credit. There is no requirement/cost for this. If there are no Credits in the
            supply, this action cannot be taken.
          </li>
          <li>
            <b>Build City:</b> Place or relocate one Player City Token on the map, observing these rules: <b>a)</b> A
            player is limited to 2 cities. <b>b)</b> A city must be placed in an unoccupied hex on the map. <b>c)</b>{" "}
            Players cannot place a city in a hex reserved for water (light blue background). <b>d)</b> Players cannot
            place a city adjacent to any other city.
            <br />
            If a player has already placed their cities, they may take this Standard Project to relocate one of their
            cities to a new hex, observing all the same placement rules.
          </li>
          <li>
            <b>Import Water:</b> Place an available Water Cube from the supply onto an unoccupied hex reserved for
            water.
          </li>
          <li>
            <b>Greenhouses:</b> Place an available Greenery Cube from the supply onto an unoccupied hex not reserved for
            water.
          </li>
          <li>
            <b>Energy Farms:</b> The player gains an available Heat Cube from the supply.
          </li>
        </ol>

        <h2 id="rules-tokens">Resource Tokens</h2>
        <p>
          When a Parameter Cube is placed in a space reserved for a Water Cube that has a Resource Token icon printed on
          it, that player gains a Token matching that icon from the supply. If there are no matching Resource Tokens
          available, the player gains nothing. A Resource Token can be spent <i>by returning it to the supply</i> when a
          player needs that matching Tag for a Project or Standard Project.
        </p>
        <p>
          Some Projects offer the activating player their choice of an available Resource Token. When this ability is
          activated, the Resource Token comes from the supply. The three types of Resource Tokens are Nature (×2),
          Production and Science: <TokenIcon tag="nature" size={18} />
          <TokenIcon tag="nature" size={18} />
          <TokenIcon tag="production" size={18} />
          <TokenIcon tag="science" size={18} />
        </p>

        <h2 id="rules-generations">Generations (Gameplay)</h2>
        <p>
          The White Player begins odd Generations and the Black Player begins even Generations. Each Generation (round)
          the following phases happen in this order:
        </p>
        <ol>
          <li>
            <b>Research Phase</b>
          </li>
          <li>
            <b>Action Phase</b>
          </li>
          <li>
            <b>Income Phase</b>
          </li>
        </ol>
        <h3>G.1 Research Phase</h3>
        <p>
          The first phase of each Generation is the Research Phase. During this phase, the players will draw the Project
          cards that they will have access to that Generation (if you have gone through Setup, the first
          Generation&apos;s cards have already been drawn). Starting with the Generation&apos;s start player, take a
          Project card from the draw pile, flip it face-up, and decide which Project will face you and which will face
          your opponent. The second player repeats this process for the second Project card. The starting player then
          repeats this process for the third and final Project card. At the end of the Research Phase, each player will
          have access to only the 3 Projects that are facing them.
        </p>
        <h3>G.2 Action Phase</h3>
        <p>
          The Generation&apos;s start player will either complete one of their Project cards, complete a Standard
          Project, or Pass. After they take one action, the second player will take one action. Actions will be taken,
          one at a time, between each player, until one player passes. After a player passes, they can no longer take
          any actions during that action phase. The player who has not passed can continue taking actions until they
          pass.
        </p>
        <p>
          In order to complete a Project or a Standard Project, the player must have the required Tags, Credits, and
          meet any Parameters listed. If a player cannot meet all the requirements, they cannot activate the Project or
          Standard Project.{" "}
          <i>
            Note: Players have access to the Tags provided on the bottom of their Project cards whether the Project is
            activated or not.
          </i>
        </p>
        <p>
          <b>
            <i>Reminders:</i>
          </b>{" "}
          A player may never complete the same Project twice in the same Generation. A player may only complete 1
          Standard Project per Generation. If a player should gain Credits because of an action and there are not enough
          available from the supply, they receive what is in the supply and the rest are lost. Credits placed on
          Projects cannot be removed during the Action Phase.
        </p>
        <p>
          When both players have passed, all Credits on Projects are returned to the supply. The Project cards for that
          Generation are discarded (shuffle the discard pile when the draw pile is empty to create a new draw pile).
        </p>
        <h3>G.3 Income Phase</h3>
        <p>
          Starting with the Generation&apos;s start player, they will collect <b>1 Credit for each of their cities.</b>{" "}
          They will also collect <b>1 Credit for each Water Cube adjacent to each of their cities.</b> A Water Cube
          touching both of a player&apos;s cities counts for each of those cities.
        </p>
        <p>
          After the start player has added their Income Phase Credits to any Credits they did not use during the Action
          Phase, they must <b>return to the supply all Credits above 5</b> (Martian taxes are severe). The second player
          collects income following the same rules.
        </p>
        <p>
          <b>Check for End Game:</b> If the supply of Parameter Cubes has not been exhausted from at least 2 of the 3
          types and there is at least one unoccupied hex on the map, the next Generation begins and the start player
          will shift to the player who was not the start player during the current Generation.
        </p>
        <p>
          If the supply of Parameter Cubes has been exhausted from at least 2 of the 3 types <b>OR</b> there are no more
          unoccupied hexes, the game is over and final scoring takes place.
        </p>

        <h2 id="rules-scoring">End Game Scoring</h2>
        <p>Once the last Generation has completed, the players will calculate their scores:</p>
        <p>
          <b>Each City scores:</b>
          <br />1 point for each adjacent Greenery Cube.
          <br />
          −1 point for each adjacent Heat Cube.
        </p>
        <p>
          <b>Greenery &amp; Water Cubes each score</b> 1 Point to the owner of a city adjacent to it if it is only
          adjacent to one of the players&apos; cities, not both.
        </p>
        <p>
          <b>Heat Cubes score:</b> 1 point for each Heat Cube in the player&apos;s personal supply.
        </p>
        <p>
          If players tie, compare the following until one player has more than the other player in this order: 1. Points
          from Cities. 2. Points from Greenery Cubes. 3. Points from Water Cubes. 4. Points from Heat Cubes.
        </p>

        <h2 id="rules-optional">Optional Setup</h2>
        <p className="trp-rules-note">In the app: turn on “Intense setup” when starting a game.</p>
        <p>
          If players want a more intense game, apply the following rule: <b>During setup,</b> arrange the Parameter
          Cubes in a straight line by type. First row: the 7 Greenery Cubes, placing 1 Heat Cube with the 4th Greenery
          Cube. Second row: the remaining 10 Heat Cubes, placing 1 Water Cube with the 8th Heat Cube. Third row: the
          remaining 3 Water Cubes.
        </p>
        <p>
          When a Parameter Cube is taken from the supply, take the leftmost available Parameter Cube of its type. When a
          player places the 4th Greenery Cube, they also get a Heat Cube. When a player gains the 8th Heat Cube, they
          also get to place a Water Cube.
        </p>
        <p>
          Note: If the 11th Heat Cube or 4th Water Cube is needed because of a Project or Standard Project, and it is
          still attached to the Greenery or Heat Cube, respectively, remove the needed Cube and the bonus placement will
          no longer apply to that Parameter.
        </p>

        <h2 id="rules-solitaire">Solitaire Play</h2>
        <p className="trp-rules-note">Not in the app yet.</p>
        <p>All the rules for a 2 player game are used with the following exceptions:</p>
        <p>
          <b>During Setup</b>, place 1 of the Black City Tokens and 5 Credits, and use the Generations Tracker (with
          Mars Tracker Token).
        </p>
        <p>
          <b>Place opponent cities:</b> After shuffling the Project Cards, flip and reveal one. Of the 2 Project costs
          shown, take the lower cost and, counting that number of spaces starting from the top leftmost hex, moving left
          to right, top to bottom (skipping spaces reserved for water), place 1 of the Black City Tokens in that hex.
          Then, taking the higher cost, count that number of spaces starting from the bottom rightmost hex, moving right
          to left, bottom to top (skipping spaces reserved for water), place the other Black City Token in that hex.
          These are the dummy player&apos;s cities and will not move for the remainder of the game. Discard the Project
          card that was used.
        </p>
        <p>
          <b>You are the White player.</b> You go first in every Generation and are <b>strictly limited</b> to 5
          Credits.
        </p>
        <p>
          <b>During the Research Phase</b>, you may look at all three Project cards and decide which Projects will face
          you.
        </p>
        <p>
          <b>During the Action Phase</b> the dummy player automatically passes.
        </p>
        <p>
          <b>During the Income Phase</b>, the dummy player collects no income.
        </p>
        <p>
          <b>GOAL:</b> The player has <b>12 Generations</b> to complete the goal of exhausting{" "}
          <b>all 3 types of Parameter Cubes.</b>
        </p>

        <h2 id="rules-expansion">Corporations, Awards, Milestones</h2>
        <p className="trp-rules-note">Not in the app yet.</p>
        <h3>Components</h3>
        <ol>
          <li>Corporations Cards ×6 (Grey)</li>
          <li>Awards Cards ×6 (Pink)</li>
          <li>Milestones Cards ×6 (Blue)</li>
        </ol>
        <p>
          <b>Before the game begins,</b> give each player 2 Corporations cards, 2 Milestones cards, and 2 Awards cards
          from which to choose (the rest will not be used this game).
        </p>
        <p>
          When placing their first city, each player must reveal which Corporation they chose and take the corresponding
          amount of Credits (the amount of Credits you receive may differ from that stated in the base rules).
        </p>
        <p>Then each player reveals which Milestone they chose and place them beside the board.</p>
        <p>
          Each player will also choose which of their Awards will be available and place them next to the Milestones
          cards.
        </p>
        <p>
          Once both players have done this, there should be 2 Milestones and 2 Awards cards near the Mars board, and
          each player should have a Corporation in front of them. Corporations give the player who picked it a special
          ability that only they can use.
        </p>
        <p>Return the unused C/A/M cards to the box.</p>
        <p>
          <b>Corporations:</b> May give you special projects or abilities you can use throughout the game.
        </p>
        <p>
          <b>Fund a Milestone*:</b> As an action, if you meet its requirements, as stated on the card. Milestones are
          each worth 1 point at game end. The player takes the card immediately.
        </p>
        <p>
          <b>Fund an Award*:</b> You do not need to meet any requirement to fund an Award as an action. Awards are worth
          2 points at the end of the game. The player should turn the card sideways so that both players are aware that
          it has been funded.
        </p>
        <p>
          *The cost to fund a Milestone/Award is based on how many have already been funded. The <b>first</b> of either
          type costs 1 Credit. The <b>second</b> of either type costs 2 Credits. The <b>third</b>, and final, card of
          either type costs 3 Credits. The <b>fourth</b> card cannot be funded and must be removed once the third card
          is funded.
        </p>

        <p className="trp-rules-end">
          <CityIcon seat={0} size={22} /> <CityIcon seat={1} size={22} />
        </p>
        <button type="button" className="trp-btn trp-btn-main trp-btn-big" onClick={onClose}>
          Back to game
        </button>
      </article>
    </div>
  );
}

/** A small hex like the map's, for the map legend. */
function HexSwatch({ ring, water, children }: { ring?: string; water?: boolean; children?: React.ReactNode }) {
  return (
    <svg className="trp-icon" width={34} height={38} viewBox="-20 -22 40 44" aria-hidden="true">
      <polygon
        points="0,-20 17.3,-10 17.3,10 0,20 -17.3,10 -17.3,-10"
        fill={water ? "#5f74d6" : "#b4573a"}
        stroke={ring ?? "#f4f1ea"}
        strokeWidth={ring ? 5 : 1.5}
      />
      {children && <g transform="translate(-9 -9)">{children}</g>}
    </svg>
  );
}
