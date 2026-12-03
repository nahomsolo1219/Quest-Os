"use client";

import { useState } from "react";
import { MealLabel, Pills } from "./coming-soon/experience";
import { mealFor, type Fasting, type Goal } from "./coming-soon/boxes";
import cs from "./coming-soon/experience.module.css";
import { S } from "./strings";

const GOALS: { value: Goal; label: string }[] = [
  { value: "lose", label: "Lose fat" },
  { value: "healthy", label: "Eat better" },
  { value: "build", label: "Build muscle" },
];
const FASTING: { value: Fasting; label: string }[] = [
  { value: "none", label: "I don’t fast" },
  { value: "wed_fri", label: "Wednesdays and Fridays" },
  { value: "seasons", label: "Wed, Fri and fasting seasons" },
];

/** The coming-soon meal label, reused on the home page: pick a goal and the label rewrites itself. */
export function HomeLabel() {
  const [goal, setGoal] = useState<Goal>("healthy");
  const [fasting, setFasting] = useState<Fasting>("none");
  return (
    <div className={`${cs.stage} !flex flex-col !gap-5`}>
      <h2 className={`${cs.trayTitle} !mb-0`}>{S.labelTitle}</h2>
      <MealLabel meal={mealFor(goal, fasting)} name="" joined={false} position={null} />
      <div className={cs.controls}>
        <p className={cs.controlsTitle}>{S.labelControls}</p>
        <Pills name="goal" legend={S.goalLegend} value={goal} onChange={setGoal} options={GOALS} />
        <Pills name="fasting" legend={S.fastingLegend} value={fasting} onChange={setFasting} options={FASTING} />
      </div>
    </div>
  );
}
