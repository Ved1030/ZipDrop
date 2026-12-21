function sanitizeDownloadFilename(value) {
  const name = String(value || 'download').normalize('NFC').replace(/\\/g, '/').split('/').pop()
    .replace(/[\x00-\x1f\x7f";<>:|?*\u202a-\u202e\u2066-\u2069]/g, '_').trim().replace(/[. ]+$/g, '').slice(0, 180);
  return name && !/^\.+$/.test(name) ? name : 'download';
}
function attachment(value) {
  const name = sanitizeDownloadFilename(value);
  const ascii = name.replace(/[^\x20-\x7e]/g, '_');
  const encoded = encodeURIComponent(name.replace(/[\ud800-\udfff]/gu, '_')).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
function downloadHeaders(req, res, next) {
  const set = res.setHeader;
  res.setHeader = function(name, value) {
    if (String(name).toLowerCase() === 'content-disposition') {
      const text = String(value);
      const extended = text.match(/filename\*=UTF-8''([^;]*)/i);
      const match = text.match(/filename=(.*)$/i);
      if (extended) {
        try { value = attachment(decodeURIComponent(extended[1])); }
        catch { value = attachment('download'); }
      } else if (match) value = attachment(match[1].replace(/^"|"$/g, ''));
    }
    return set.call(this, name, value);
  };
  next();
}
module.exports = { sanitizeDownloadFilename, attachment, downloadHeaders };
