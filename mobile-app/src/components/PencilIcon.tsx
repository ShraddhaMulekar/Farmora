import Svg, { Path } from 'react-native-svg';

type PencilIconProps = {
  size?: number;
  color?: string;
};

function PencilIcon({ size = 16, color = '#2563eb' }: PencilIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 20h4.243L20 8.243l-4.243-4.243L4 15.757V20Zm2-3.586L15.757 6.657l1.586 1.586L7.586 18H6v-1.586ZM17.5 3l3.5 3.5 1.5-1.5L19 1.5 17.5 3Z"
        fill={color}
      />
    </Svg>
  );
}

export default PencilIcon;
