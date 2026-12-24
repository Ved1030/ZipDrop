import { Deflate, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { installFolderZipWorker } from "../../shared/folderZipWorker";
import { createZip64Writer } from "../../shared/zip64Writer";

installFolderZipWorker(onChunk => {
  const zip = new Zip((error, data) => { if (error) throw error; onChunk(data); });
  return {
    add(path, directory) {
      const entry = directory ? new ZipPassThrough(path + "/") : new ZipDeflate(path, { level: 6 });
      zip.add(entry);
      return (bytes, final) => entry.push(bytes, final);
    },
    end: () => zip.end(),
    terminate: () => zip.terminate(),
  };
}, onChunk => createZip64Writer(onChunk, output => new Deflate({ level: 6 }, output)));
