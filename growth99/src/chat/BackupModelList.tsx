// Growth99 customization: the menu "Add a backup AI" opens (Bot settings and the bot profile): the chat's two panes on
// the Growth99 skins at desktop width, upstream's list elsewhere.
import { SimpleModelList, type SimpleModelListProps } from "@/components/SimpleModelMenu";
import { v6ModelMenu } from "./ModelPickerPanes";

export function BackupModelList(props: SimpleModelListProps) {
  return v6ModelMenu(props) ?? <SimpleModelList {...props} />;
}
