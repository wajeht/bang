// After a command without a page of its own, people continue where they were.
if (history.length > 1) history.back();
else location.replace('/');
