(() => {
  const planner = $('.planner');
  const title = $('#planner-title');
  const art = $('.book-art');
  const steps = all('.step', planner);
  const captions = ['Event enquiry', 'Event details', 'Your services', 'Review'];
  const titles = ['What’s the <em>occasion?</em>', 'The <em>details.</em>', 'Your <em>crew.</em>', 'Your <em>request.</em>'];
  const size = $('#party-size');
  const boxes = all('#event-services input');
  const options = all('.option');
  const calendar = $('.calendar');
  const openDate = $('#date-open');
  const page = $('.book-page');
  let selected, step = 0, date, message, targetImage = 'toast';
  const pretty = d => d.toLocaleDateString('en-CA', {year:'numeric',month:'long',day:'numeric'});
  function artwork(name) {
    targetImage = name;
    const old = $('img',art);
    if (old.getAttribute('src') === 'media/' + name + '.webp') return;
    const img = new Image();
    img.alt = '';
    img.onload = () => {
      if (name !== targetImage || old !== $('img',art)) return;
      art.prepend(img);
      old.classList.add('receding');
      setTimeout(() => old.remove(),650);
    };
    img.src = 'media/' + name + '.webp';
  }
  function display(n) {
    step = n;
    page.hidden = false;
    calendar.hidden = true;
    title.innerHTML = titles[n];
    steps.forEach((item,index) => item.hidden = index !== n);
    all('.progress i').forEach((item,index) => item.classList.toggle('filled',index <= n));
    $('#step-count').textContent = 'Step ' + (n+1) + ' of 4';
    $('.book-caption').textContent = (n === 1 && selected) ? selected.textContent : captions[n];
    artwork(selected?.dataset.photo || 'toast');
    if (n === 3) summarize();
    $('#date-open').setAttribute('aria-label',date ? 'Event date, ' + pretty(date) : 'Event date Optional');
    if (!reduced.matches) page.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:390,easing:'ease-out'});
    title.focus({preventScroll:true});
    planner.scrollTop = 0;
  }
  all('[data-quote]').forEach(button => {
    button.setAttribute('aria-haspopup','dialog');
    button.onclick = () => {
      for (const box of boxes) if (box.value === button.dataset.quote) box.checked = true;
      if (button.id === 'bar-quote') size.value = guests.value;
      setError('');
      planner.showModal();
      display(0);
      for (const option of options) {
        const preload = new Image();
        preload.src = 'media/' + option.dataset.photo + '.webp';
      }
    };
  });
  options.forEach(button => {
    function preview() { artwork(button.dataset.photo); }
    button.addEventListener('pointerenter',e => { if (e.pointerType === 'mouse') preview(); });
    button.onfocus = preview;
    button.onclick = () => {
      selected = button;
      options.forEach(option => option.classList.toggle('selected',option === button));
      display(1);
    };
  });
  $('#occasions').onpointerleave = () => artwork(selected?.dataset.photo || 'toast');
  all('.back',planner).forEach(button => button.onclick = () => display(step-1));
  function setError(text) {
    $('#size-error').textContent = text;
    size.setAttribute('aria-invalid',String(Boolean(text)));
    if (text) size.focus();
  }
  size.oninput = () => setError('');
  all('.stepper button').forEach((button,i) => button.onclick = () => {
    const count = parseInt(size.value,10) || 0;
    size.value = Math.max(1,Math.min(100000,count + (i ? 5 : -5)));
    setError('');
  });
  $('#event-info').onsubmit = e => {
    e.preventDefault();
    const n = size.value.trim();
    if (!/^\d+$/.test(n) || Number(n)<1 || Number(n)>100000) {
      setError(Number(n) > 100000 ? 'For more than 100,000 guests, please call us.' : 'Enter your estimated guest count as a whole number.');
      return;
    }
    size.value = Number(n);
    if (date && date < today()) { showCalendar(); return; }
    display(2);
  };
  $('#event-services').onsubmit = e => { e.preventDefault(); display(3); };

  // Dates are calendar days in Toronto, regardless of the visitor's time zone.
  function today() {
    const formatter = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Toronto',year:'numeric',month:'numeric',day:'numeric'});
    const p = Object.fromEntries(formatter.formatToParts().map(part=>[part.type,Number(part.value)]));
    return new Date(p.year,p.month-1,p.day);
  }
  const [prev,next] = all('.month-nav button');
  let month;
  function drawMonth(focusDay) {
    const now = today();
    const y = month.getFullYear(), m = month.getMonth();
    $('#month').textContent = month.toLocaleDateString('en-CA',{year:'numeric',month:'long'});
    prev.disabled = new Date(y,m,1) <= now;
    const days = $('.days');
    days.replaceChildren();
    const end = new Date(y,m+1,0).getDate();
    for (let i=1;i<=end;i++) {
      const value = new Date(y,m,i);
      const button = document.createElement('button');
      button.textContent = i;
      if (i === 1) button.style.gridColumnStart = value.getDay()+1;
      button.disabled = value < now;
      button.setAttribute('aria-label',pretty(value));
      button.setAttribute('aria-pressed',String(+value === +date));
      if (+value === +now) button.setAttribute('aria-current','date');
      button.onclick = () => { date = value; hideCalendar(); };
      button.onkeydown = e => {
        const move = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
        if (!move) return;
        e.preventDefault();
        const to = new Date(y,m,i+move);
        if (to < now) return;
        month = new Date(to.getFullYear(),to.getMonth(),1);
        drawMonth(to.getDate());
      };
      days.append(button);
    }
    const active = days.children[focusDay-1];
    const target = active && !active.disabled ? active : $('button:not(:disabled)',days);
    all('button',days).forEach(btn => btn.tabIndex = btn === target ? 0 : -1);
    if (focusDay || prev.disabled && document.activeElement !== next) target.focus({preventScroll:true});
  }
  function showCalendar() {
    const first = date && date >= today() ? date : today();
    month = new Date(first.getFullYear(),first.getMonth(),1);
    page.hidden = true;
    calendar.hidden = false;
    drawMonth(first.getDate());
    planner.scrollTop = 0;
  }
  function hideCalendar() {
    calendar.hidden = true;
    page.hidden = false;
    $('span',openDate).textContent = date ? pretty(date) : 'Choose a date';
    openDate.classList.toggle('chosen',!!date);
    openDate.setAttribute('aria-label',date ? 'Event date, ' + pretty(date) : 'Event date Optional');
    openDate.focus();
  }
  openDate.onclick = showCalendar;
  prev.onclick = () => { month.setMonth(month.getMonth()-1); drawMonth(); };
  next.onclick = () => { month.setMonth(month.getMonth()+1); drawMonth(); };
  $('.back-date').onclick = hideCalendar;
  $('.clear-date').onclick = () => { date = undefined; hideCalendar(); };
  planner.addEventListener('cancel',e => {
    if (!calendar.hidden) { e.preventDefault(); hideCalendar(); }
  });

  function summarize() {
    const fields = [
      ['Occasion',selected.textContent],
      ['Guests',size.value],
      ['Date',date ? pretty(date) : 'To be confirmed'],
      ['Location',$('#venue').value.trim() || 'To be confirmed'],
      ['Services',boxes.filter(b=>b.checked).map(b=>b.value).join(', ') || 'Please recommend a team']
    ];
    const notes = $('#details').value.trim();
    if (notes) fields.push(['Notes',notes]);
    const list = $('#review dl');
    list.replaceChildren();
    for (const [key,value] of fields) {
      const term = document.createElement('dt'), answer = document.createElement('dd');
      term.textContent = key;
      answer.textContent = value;
      list.append(term,answer);
    }
    const subject = 'Quote request — ' + selected.textContent + ' for ' + size.value + ' guests';
    message = ['Hello Royal Event Crew,','','Could you confirm availability and send a quote for my event?','',
      ...fields.map(([key,value])=>key + ' — ' + value),'','Thank you!'].join('\n');
    $('#send').href = 'mailto:royaleventcrew@gmail.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
    $('.copy-request').textContent = 'Copy request';
    $('#manual-copy').hidden = true;
    $('#notice').textContent = '';
  }
  $('.copy-request').onclick = async e => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(message);
      button.textContent = 'Copied';
      $('#notice').textContent = 'Request copied to clipboard';
    } catch {
      const manual = $('#manual-copy');
      manual.value = message;
      manual.hidden = false;
      manual.select();
      button.textContent = 'Text selected for copying';
    }
  };
})();
