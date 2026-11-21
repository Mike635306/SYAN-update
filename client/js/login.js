document.addEventListener('DOMContentLoaded', () => {
  const authForm = document.getElementById('authForm');
  const saveBtn = document.getElementById('saveBtn');
  const authStatus = document.getElementById('authStatus');
  const authTitle = document.getElementById('authTitle');
  const fullNameInput = document.getElementById('fullName');
  const phoneInput = document.getElementById('phoneField');
  const loginInput = document.getElementById('loginField');
  const passwordInput = document.getElementById('passwordField');
  const codeInput = document.getElementById('codeField');
  const modeToggle = document.getElementById('modeToggle');
  const resetToggle = document.getElementById('resetToggle');
  const authIntro = document.getElementById('authIntro');
  const codeLabel = document.getElementById('codeLabel');
  const resendCodeBtn = document.getElementById('resendCodeBtn');
  let authMode = 'login';
  let registrationCodeSent = false;
  let resetCodeSent = false;

  const redirectIfSessionExists = () => {
    const token = localStorage.getItem('synapse_session_token');
    const expiresAt = Number(localStorage.getItem('synapse_session_expires') || 0);
    if (token && expiresAt > Date.now()) {
      window.location.replace('/index.html');
      return true;
    }
    if (token) {
      localStorage.removeItem('synapse_session_token');
      localStorage.removeItem('synapse_session_expires');
    }
    return false;
  };

  const setMode = (mode) => {
    const modeChanged = authMode !== mode;
    authMode = mode;
    if (modeChanged) {
      registrationCodeSent = false;
      resetCodeSent = false;
      if (codeInput) codeInput.value = '';
    }
    const isRegister = mode === 'register';
    const isReset = mode === 'reset';
    const showCode = (isRegister && registrationCodeSent) || (isReset && resetCodeSent);
    const needsCode = showCode;
    if (fullNameInput && fullNameInput.parentElement) fullNameInput.parentElement.style.display = isRegister ? 'block' : 'none';
    if (phoneInput && phoneInput.parentElement) phoneInput.parentElement.style.display = isRegister ? 'block' : 'none';
    if (phoneInput) phoneInput.disabled = isRegister && registrationCodeSent;
    if (loginInput) loginInput.disabled = (isRegister && registrationCodeSent) || (isReset && resetCodeSent);
    if (codeInput && codeInput.parentElement) codeInput.parentElement.style.display = showCode ? 'block' : 'none';
    if (fullNameInput) fullNameInput.required = isRegister;
    if (phoneInput) phoneInput.required = isRegister;
    if (passwordInput) {
      passwordInput.required = !isReset || resetCodeSent;
      passwordInput.autocomplete = isRegister || isReset ? 'new-password' : 'current-password';
      passwordInput.placeholder = isReset ? 'Новый пароль, не менее 8 символов' : 'Не менее 8 символов';
      if (passwordInput.parentElement) {
        passwordInput.parentElement.style.display = (!isReset || resetCodeSent) ? 'block' : 'none';
      }
    }
    if (authTitle) {
      authTitle.textContent = isRegister ? 'Регистрация' : isReset ? 'Сброс пароля' : 'Вход';
    }
    if (saveBtn) {
      saveBtn.textContent = isRegister
        ? (registrationCodeSent ? 'Подтвердить email' : 'Отправить код')
        : isReset
          ? (resetCodeSent ? 'Сменить пароль' : 'Отправить код')
          : 'Войти';
    }
    if (modeToggle) {
      modeToggle.textContent = isRegister ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт';
      modeToggle.style.display = isReset ? 'none' : 'inline-flex';
    }
    if (resetToggle) {
      resetToggle.textContent = isReset ? 'Вернуться ко входу' : 'Забыли пароль?';
      resetToggle.style.display = isRegister ? 'none' : 'inline-flex';
    }
    if (codeInput) codeInput.required = needsCode;
    if (resendCodeBtn) resendCodeBtn.hidden = !((isRegister && registrationCodeSent) || (isReset && resetCodeSent));
    if (codeLabel) codeLabel.firstChild.textContent = isReset ? 'Код для сброса пароля' : 'Код из письма';
    if (authIntro) {
      authIntro.textContent = isRegister
        ? 'Создайте аккаунт: укажите имя, телефон, email и пароль. Код придёт на ваш email.'
        : isReset
          ? 'Укажите email — код придёт на него, затем задайте новый пароль.'
          : 'Введите email и пароль, чтобы открыть свои чаты.';
    }
  };

  const showAuthStatus = (message, type = 'info') => {
    if (!authStatus) return;
    authStatus.textContent = message;
    authStatus.dataset.type = type;
    authStatus.style.display = message ? 'block' : 'none';
  };

  const rememberSession = ({ user, session }) => {
    try {
      localStorage.setItem('synapse_user_name', user.name || user.login || 'User');
      localStorage.setItem('synapse_user_id', user.id);
      localStorage.setItem('synapse_user_login', user.login || '');
      localStorage.setItem('synapse_session_token', session.token);
      localStorage.setItem('synapse_session_expires', String(session.expiresAt || Date.now() + 86400000));
    } catch (e) {}
  };

  const readAuthResponse = async (response, fallback) => {
    let resultData;
    try {
      resultData = await response.json();
    } catch {
      throw new Error(response.ok ? 'Сервер вернул некорректный ответ.' : `${fallback} (HTTP ${response.status})`);
    }
    if (!response.ok) {
      throw new Error(resultData.error || `${fallback} (HTTP ${response.status})`);
    }
    return resultData;
  };

  const requestCode = async ({ purpose, name = '', phone = '', password = '' }) => {
    const login = loginInput?.value.trim() || '';
    if (!login) {
      showAuthStatus('Укажите email.', 'error');
      loginInput?.focus();
      return null;
    }

    const response = await fetch('/auth/request-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, purpose, name, phone, password }),
    });
    const requestData = await readAuthResponse(response, 'Не удалось отправить код');
    if (requestData.sentToEmail !== true) {
      throw new Error('Сервер не подтвердил отправку письма. Запросите код ещё раз.');
    }
    return requestData;
  };

  const sendRegistrationCode = async () => {
    const name = fullNameInput?.value.trim() || '';
    const phone = phoneInput?.value.trim() || '';
    const password = passwordInput?.value.trim() || '';
    if (!name) {
      showAuthStatus('Укажите имя.', 'error');
      fullNameInput?.focus();
      return;
    }
    if (!phone) {
      showAuthStatus('Укажите номер телефона.', 'error');
      phoneInput?.focus();
      return;
    }
    if (password.length < 8) {
      showAuthStatus('Пароль должен содержать минимум 8 символов.', 'error');
      passwordInput?.focus();
      return;
    }

    saveBtn.disabled = true;
    if (resendCodeBtn) resendCodeBtn.disabled = true;
    showAuthStatus('', 'info');
    try {
      const requestData = await requestCode({ purpose: 'register', name, phone, password });
      if (!requestData) return;
      registrationCodeSent = true;
      setMode('register');
      showAuthStatus(`Код отправлен на ${requestData.sentTo || loginInput.value.trim()}. Проверьте входящие и «Спам». Код действует 5 минут.`, 'code');
      codeInput?.focus();
    } catch (error) {
      const message = error instanceof TypeError
        ? 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.'
        : error.message || 'Не удалось отправить код. Попробуйте снова.';
      showAuthStatus(message, 'error');
    } finally {
      saveBtn.disabled = false;
      if (resendCodeBtn) resendCodeBtn.disabled = false;
      setMode(authMode);
    }
  };

  const sendResetCode = async () => {
    saveBtn.disabled = true;
    if (resendCodeBtn) resendCodeBtn.disabled = true;
    showAuthStatus('', 'info');
    try {
      const requestData = await requestCode({ purpose: 'reset' });
      if (!requestData) return;
      resetCodeSent = true;
      setMode('reset');
      showAuthStatus(`Код отправлен на ${requestData.sentTo || loginInput.value.trim()}. Проверьте входящие и «Спам». Код действует 5 минут.`, 'code');
      codeInput?.focus();
    } catch (error) {
      const message = error instanceof TypeError
        ? 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.'
        : error.message || 'Не удалось отправить код. Попробуйте снова.';
      showAuthStatus(message, 'error');
    } finally {
      saveBtn.disabled = false;
      if (resendCodeBtn) resendCodeBtn.disabled = false;
      setMode(authMode);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = fullNameInput?.value.trim() || '';
    const login = loginInput?.value.trim() || '';
    const password = passwordInput?.value.trim() || '';
    const code = codeInput?.value.trim() || '';

    saveBtn.disabled = true;
    showAuthStatus('', 'info');
    try {
      if (authMode === 'register') {
        if (!registrationCodeSent) {
          await sendRegistrationCode();
          return;
        }

        const result = await fetch('/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, login, password, code }),
        });
        const resultData = await readAuthResponse(result, 'Регистрация не удалась');
        registrationCodeSent = false;
        if (codeInput) codeInput.value = '';
        showAuthStatus('Регистрация успешно завершена.', 'success');
        rememberSession(resultData);
        window.location.href = '/index.html';
        return;
      }

      if (authMode === 'reset') {
        if (!resetCodeSent) {
          await sendResetCode();
          return;
        }
        const result = await fetch('/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, code, newPassword: password }),
        });
        await readAuthResponse(result, 'Сброс пароля не удался');
        showAuthStatus('Пароль изменён. Теперь войдите с новым паролем.', 'success');
        setMode('login');
        if (codeInput) codeInput.value = '';
        return;
      }

      const result = await fetch('/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password }),
      });
      const resultData = await readAuthResponse(result, 'Не удалось войти');
      rememberSession(resultData);
      window.location.href = '/index.html';
    } catch (error) {
      const message = error instanceof TypeError
        ? 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.'
        : error.message || 'Не удалось выполнить вход. Проверьте данные и повторите попытку.';
      showAuthStatus(message, 'error');
    } finally {
      saveBtn.disabled = false;
      setMode(authMode);
    }
  };

  if (redirectIfSessionExists()) {
    // Session redirect happens inside the helper.
  } else {
    modeToggle?.addEventListener('click', () => {
      setMode(authMode === 'register' ? 'login' : 'register');
      showAuthStatus('', 'info');
    });
    resendCodeBtn?.addEventListener('click', async () => {
      if (authMode === 'register' && registrationCodeSent) {
        for (const input of [fullNameInput, phoneInput, loginInput, passwordInput]) {
          if (input && !input.reportValidity()) return;
        }
        await sendRegistrationCode();
        return;
      }
      if (authMode === 'reset' && resetCodeSent) {
        if (loginInput && !loginInput.reportValidity()) return;
        await sendResetCode();
      }
    });
    resetToggle?.addEventListener('click', () => {
      if (authMode === 'reset') {
        setMode('login');
        showAuthStatus('', 'info');
        return;
      }
      setMode('reset');
      showAuthStatus('', 'info');
    });

    setMode('login');
    authForm?.addEventListener('submit', handleSubmit);

    const savedName = localStorage.getItem('synapse_user_name');
    if (savedName && fullNameInput) {
      fullNameInput.value = savedName;
    }
  }
});
