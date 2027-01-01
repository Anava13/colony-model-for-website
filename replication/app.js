/* Entry point of the replication lesson. */
import { startGuidedLesson } from '../guided/controller/guided-controller.js';
import { STEPS } from './model/steps.js';
import { drawing } from './view/drawing.js';

startGuidedLesson(document.getElementById('lesson'), { steps: STEPS, drawing, fullModel: 'full/' });
