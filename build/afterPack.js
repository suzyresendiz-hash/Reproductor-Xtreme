// Pone el icono y la información (nombre, versión) dentro de ReproductorXP.exe
const fs = require('fs');
const path = require('path');

exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const R = await import('resedit');
  const exePath = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const exe = R.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = R.NtExecutableResource.from(exe);
  const ico = R.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const grupos = R.Resource.IconGroupEntry.fromEntries(res.entries);
  const g = grupos[0] || { id: 1, lang: 1033 };
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i => i.data));
  const version = ctx.packager.appInfo.version.split('.').map(Number).concat([0, 0, 0]).slice(0, 4);
  const vi = R.Resource.VersionInfo.fromEntries(res.entries)[0] || R.Resource.VersionInfo.createEmpty();
  vi.setFileVersion(...version);
  vi.setProductVersion(...version);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: 'Reproductor XP', ProductName: 'Reproductor XP', CompanyName: 'Reproductor XP',
    InternalName: 'ReproductorXP', OriginalFilename: 'ReproductorXP.exe', LegalCopyright: ''
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  // La firma de desarrollo de castLabs no sirve para el .exe renombrado: se quita para no confundir
  try { fs.unlinkSync(path.join(ctx.appOutDir, 'electron.exe.sig')); } catch (e) {}
  console.log('  • icono y datos del .exe listos');
};
