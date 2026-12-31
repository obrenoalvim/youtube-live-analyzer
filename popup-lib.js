const csvField = (value) => {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const PopupLib = {
  buildTopicsCsv(topics) {
    const rows = topics
      .slice()
      .sort((a, b) => b[1] - a[1])
      .slice(0, 1000)
      .map(([topic, count]) => `${csvField(topic)};${csvField(count)}`);
    return `\uFEFF${['assunto;contagem', ...rows].join('\r\n')}\r\n`;
  },

  topicsCsvFileName(date) {
    const pad = (n) => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return `live-topics-${day}-${pad(date.getHours())}${pad(date.getMinutes())}.csv`;
  },
};
