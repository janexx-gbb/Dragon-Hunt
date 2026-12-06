if (
  [
    'devsmode',
    'devreleasebeta',
    'devrb',
    'devreleasemain',
    'devrm',
    'devadddragon',
    'devaddrarity',
    'devlistunreleased',
  ].includes(rawCommandName)
) {
  await handleDevReleaseCommands(message, rawCommandName, args);
  return;
}