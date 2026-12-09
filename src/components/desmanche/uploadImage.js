import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '../../lib/firebase';
import imageCompression from 'browser-image-compression';
import {
  ErroUpload,
  avisarErroUpload,
  contentTypeDoUpload,
  mensagemDoErroUpload,
  validarArquivoParaUpload,
} from '../../lib/uploadStorage';

/**
 * Reduz fotos de 5MB para ~200KB.
 * Vital para o limite de 0.5GB do seu Plano Gratuito.
 */
const comprimirArquivo = async (file) => {
  const options = {
    maxSizeMB: 0.2,          // Máximo de 200KB
    maxWidthOrHeight: 1080,  // Resolução Full HD
    useWebWorker: true,
    fileType: 'image/jpeg'   // JPEG é mais leve
  };

  try {
    return await imageCompression(file, options);
  } catch (error) {
    console.error("Erro na compressão, enviando original:", error);
    return file;
  }
};

/**
 * Sobe um arquivo para `oficinas/{oficinaId}/{prefix}/...`.
 *
 * D-23.45 — duas correções de comportamento:
 *   • metadata com o contentType REAL do arquivo (antes ia sem metadata e o
 *     Storage gravava application/octet-stream, o que quebra preview e a
 *     checagem `tipoPermitido()` das rules);
 *   • falha NÃO devolve mais `null`: mostra aviso ao usuário e lança
 *     `ErroUpload`, para a tela não seguir como se a foto tivesse subido.
 */
export const uploadImage = async (file, oficinaId, prefix = 'desmanche') => {
  if (!file) return null;

  const problema = validarArquivoParaUpload(file);
  if (problema) {
    avisarErroUpload(problema, { arquivo: file?.name });
    throw new ErroUpload(problema, { codigo: 'validacao', arquivo: file?.name });
  }

  if (!oficinaId) {
    const mensagem = 'Sessão sem identificador de imobiliária/oficina. Recarregue o painel e entre novamente.';
    avisarErroUpload(mensagem, { arquivo: file?.name });
    throw new ErroUpload(mensagem, { codigo: 'sem-oficina', arquivo: file?.name });
  }

  // Realiza a compactação antes do upload
  const arquivoCompactado = await comprimirArquivo(file);

  const timestamp = Date.now();
  const safeName = String(file.name || 'arquivo').replace(/[^a-zA-Z0-9.]/g, '_');
  const path = `oficinas/${oficinaId}/${prefix}/${timestamp}_${safeName}`;
  const storageRef = ref(storage, path);

  try {
    await uploadBytes(storageRef, arquivoCompactado, {
      contentType: contentTypeDoUpload(arquivoCompactado, file),
    });
    const url = await getDownloadURL(storageRef);
    return url;
  } catch (error) {
    const mensagem = mensagemDoErroUpload(error);
    avisarErroUpload(`"${file?.name || 'arquivo'}": ${mensagem}`, { arquivo: file?.name, erro: error });
    throw new ErroUpload(mensagem, {
      causa: error,
      codigo: error?.code || 'upload-falhou',
      arquivo: file?.name || '',
    });
  }
};

/**
 * Sobe o lote. Se um arquivo falhar, o lote inteiro falha (a falha já foi
 * avisada ao usuário) — antes a lista era filtrada e o arquivo desaparecia
 * sem nenhum aviso.
 */
export const uploadImages = async (files, oficinaId, prefix = 'desmanche') => {
  if (!files || files.length === 0) return [];
  const lista = Array.from(files).filter(Boolean);
  return Promise.all(lista.map(file => uploadImage(file, oficinaId, prefix)));
};

export const deleteImage = async (url) => {
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
    return true;
  } catch (e) {
    console.warn('Erro ao deletar imagem:', e);
    return false;
  }
};