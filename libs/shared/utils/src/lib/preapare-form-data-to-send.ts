export function prepareFormDataToSend(params: { data: any }) {
  const { data } = params;

  const formData = new FormData();

  if (Array.isArray(data)) {
    const records = data.map((record, index) => {
      if (!(record?.data?.file instanceof File)) return record;
      const { file, ...metadata } = record.data;
      formData.append(`file_${index}`, file);
      return { ...record, data: metadata };
    });
    formData.append("data", JSON.stringify(records));
    return formData;
  }

  if (data) {
    const dataToSend = { ...data };

    Object.keys(dataToSend).forEach((key) => {
      if (
        Array.isArray(dataToSend[key]) &&
        dataToSend[key].length > 0 &&
        dataToSend[key].every((v: unknown) => v instanceof File)
      ) {
        delete dataToSend[key];
      } else if (dataToSend[key] instanceof File) {
        delete dataToSend[key];
      }
    });
    formData.append("data", JSON.stringify(dataToSend));

    Object.entries(data).forEach(([key, value]) => {
      if (value instanceof File) {
        formData.append(key, value);
      } else if (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((v) => v instanceof File)
      ) {
        (value as File[]).forEach((file) => {
          formData.append(key, file);
        });
      }
    });
  }

  return formData;
}
