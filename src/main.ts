import { site } from '../site.config.ts';
import './styles/tokens.css';
import './styles/base.css';

document.title = site.name;

const heading = document.createElement('h1');
heading.textContent = site.name;
const description = document.createElement('p');
description.textContent = site.description;
document.querySelector('#desktop')?.append(heading, description);
