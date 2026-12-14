import { downloadTicketProjectsExcel } from "layouts/pages/ticketProjects/api/fetchTicketProjectsExcel";

/**
 * Downloads current companies, projects and sub-projects from the database
 * as a 3-sheet workbook (Müşteri / Proje / Alt Proje), matching the sample layout.
 * Users sheet/columns can be added later.
 */
export const downloadProjectImportTemplate = async () => {
  await downloadTicketProjectsExcel();
};
