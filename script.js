const menuButton = document.querySelector('.menu-button');
const nav = document.querySelector('nav');

menuButton.addEventListener('click', () => {
  const opened = nav.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', opened);
  menuButton.setAttribute('aria-label', opened ? 'Close menu' : 'Open menu');
});

document.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => {
  nav.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Open menu');
}));

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    nav.classList.remove('open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open menu');
    menuButton.focus();
  }
});

const scrollRevealTargets = [
  'main > section:not(.hero) > .section-label',
  'main > section:not(.hero) > .intro-grid',
  'main > section:not(.hero) > .solutions-heading',
  'main > section:not(.hero) > .project-head',
  'main > section:not(.hero) > .process-top',
  'main > section:not(.hero) > .why-heading',
  'main > section:not(.hero) > .audience-copy',
  'main > section:not(.hero) > .faq-copy',
  'main > section:not(.hero) > .division-card',
  'main > section:not(.hero) > .project-choice',
  'main > section:not(.hero) > .steps > article',
  'main > section:not(.hero) > .why-grid > article',
  'main > section:not(.hero) > .audience-list > article',
  'main > section:not(.hero) > .faq-list > details',
  '#contact > .contact-content',
  '#contact > .enquiry-form'
].join(',');

document.querySelectorAll(scrollRevealTargets).forEach((el, index) => {
  el.classList.add('scroll-reveal');
  el.style.setProperty('--reveal-delay', `${(index % 4) * 45}ms`);
  if (el.getBoundingClientRect().top < window.innerHeight * .92) {
    el.classList.add('in-view');
  }
});

const observer = new IntersectionObserver(entries => entries.forEach(entry => {
  if (entry.isIntersecting) {
    entry.target.classList.add('in-view');
    observer.unobserve(entry.target);
  }
}), { threshold: .04, rootMargin: '0px 0px -7% 0px' });

document.documentElement.classList.add('motion-ready');
document.querySelectorAll('.reveal, .scroll-reveal').forEach(el => observer.observe(el));

const form = document.querySelector('#enquiryForm');
const status = document.querySelector('#formStatus');
const legacyServices = {
  'Complete agricultural farm': 'Complete farm development',
  'Dairy farm': 'Dairy infrastructure',
  'Goat and sheep farm': 'Goat & sheep infrastructure',
  'Poultry farm': 'Poultry infrastructure',
  'Fish and aquaculture farm': 'Fish farming & aquaculture',
  'Polyhouse or greenhouse': 'Greenhouses & polyhouses',
  'Mushroom farm': 'Other',
  'Irrigation or farm infrastructure': 'Drip & sprinkler irrigation',
  'Other agricultural or allied project': 'Other'
};

document.querySelectorAll('[data-project-type]').forEach(link => {
  link.addEventListener('click', () => {
    form.elements.service.value = link.dataset.projectType;
  });
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  status.textContent = '';
  status.classList.remove('error');

  const endpoint = window.CONFIG?.SCRIPT_URL;
  if (!endpoint) {
    status.textContent = 'The enquiry form is not connected to a Google Sheet yet. Please email mragriengineer@gmail.com.';
    status.classList.add('error');
    return;
  }

  const submitButton = form.querySelector('button[type="submit"]');
  const defaultButtonLabel = 'Send project enquiry';
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const projectType = String(payload.service || '').trim();
  payload.projectType = projectType;
  payload.message = `Website project selection: ${projectType}\n\n${payload.message}`;
  const phoneDigits = String(payload.phone || '').replace(/\D/g, '');
  const customerEmail = String(payload.email || '').trim();
  const serviceCandidates = [...new Set([
    legacyServices[projectType],
    projectType,
    'Other',
    'Other agricultural or allied project'
  ].filter(Boolean))];

  if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    status.textContent = 'Please enter a valid phone number, including the country code if applicable.';
    status.classList.add('error');
    form.elements.phone.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.innerHTML = 'Sending… <span class="button-icon" aria-hidden="true">…</span>';

  try {
    let result;
    let lastServiceError;
    for (const service of serviceCandidates) {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...payload, service })
      });

      if (response.redirected && response.url.startsWith('https://accounts.google.com/')) {
        throw new Error('Google is redirecting the enquiry service to sign-in. The Apps Script web app needs public access.');
      }
      if (!response.ok) {
        throw new Error(`The enquiry service returned HTTP ${response.status}. Check that the Apps Script web app is deployed for public access.`);
      }
      const responseText = await response.text();
      try {
        result = JSON.parse(responseText);
      } catch {
        throw new Error('The enquiry service returned an unexpected response. Check the Apps Script deployment and try again.');
      }

      if (result.ok) break;
      if (result.error !== 'Please select a valid service.') {
        if (/email address/i.test(result.error || '') && !customerEmail) {
          throw new Error('Email is optional on the website, but the connected Google Apps Script still requires it. This enquiry was not submitted. Update and redeploy the Apps Script using the provided Code.gs, then try again.');
        }
        throw new Error(result.error || 'The enquiry could not be saved. Please try again.');
      }
      lastServiceError = result.error;
    }
    if (!result?.ok) {
      throw new Error(lastServiceError || 'The enquiry could not be saved. Please try again.');
    }

    form.reset();
    status.textContent = result.emailWarnings?.length
      ? `Your enquiry has been saved (${result.enquiryId}), but ${result.emailWarnings.join(' ')} Please contact us at mragriengineer@gmail.com if needed.`
      : `Thank you. Your enquiry ${result.enquiryId ? `(${result.enquiryId}) ` : ''}has been received. Our team will contact you soon${customerEmail ? ' by phone or email' : ' by phone'}.`;
  } catch (error) {
    if (error instanceof TypeError) {
      status.textContent = 'The Google Apps Script endpoint is not publicly reachable. In Apps Script, set the web app to execute as you and allow access to Anyone, deploy a new version, then try again. You can also email mragriengineer@gmail.com.';
    } else {
      status.textContent = /Apps Script still requires it/i.test(error.message)
        ? error.message
        : `${error.message} You can also email mragriengineer@gmail.com.`;
    }
    status.classList.add('error');
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = `${defaultButtonLabel} <span class="button-icon" aria-hidden="true">↗</span>`;
  }
});
